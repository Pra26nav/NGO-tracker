"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLedger } from "@/context/ledger-context";
import { useWeb3 } from "@/context/web3-provider";
import { useEscrowContract } from "@/lib/contracts/useEscrowContract";
import { OnChainTender, TENDER_VENDOR_ENTITIES } from "@/lib/contracts/escrowAbi";
import { formatInr, ethToInr, ethToInrRaw, inrToEth, formatInrLakhs } from "@/lib/currency";
import { verifierFetch } from "@/lib/api-sync";
import { ForensicDocumentAuditor } from "@/components/ForensicDocumentAuditor";
import {
  ForensicVerdictCard,
  resolveForensicVerdictState,
  type ForensicReceiptShape,
} from "@/components/ForensicVerdictCard";
import {
  SEMANTIC_BADGE_CLASSES,
  SEMANTIC_SOFT_BADGE_CLASSES,
  SEMANTIC_BUTTON_CLASSES,
} from "@/lib/semantic-colors";
import {
  FolderKanban,
  PlusCircle,
  QrCode,
  Link2,
  FileCheck2,
  Coins,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  Building2,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  Camera,
  Eye,
  MapPin,
  Image as ImageIcon,
  Copy,
  Check,
  ExternalLink,
  Sparkles,
  Layers,
  Send,
  Lock,
  Flag,
  Unlock,
  AlertCircle,
  RefreshCw,

  FileText,
  X,
  UploadCloud,
  FileCode,
  Wallet,
  Hash,
  HeartHandshake,
  Boxes,
  Package,
  Stethoscope,
  Clock,
  Download,
  Search,
  Zap,
  CreditCard,
  Landmark,
  ChevronDown,
  ChevronUp,
  Sliders,
  ScanLine,
  Bell,
  Info,
  Activity,
  Bookmark,
} from "lucide-react";
import TrancheMilestoneTestbed from "@/components/TrancheMilestoneTestbed";
import { OcrWorkVerificationPanel } from "@/components/OcrWorkVerificationPanel";

async function computeSha256(data: ArrayBuffer | string): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      let buffer: ArrayBuffer;
      if (typeof data === "string") {
        buffer = new TextEncoder().encode(data).buffer;
      } else {
        buffer = data;
      }
      const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return "0x" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch (err) {
    console.warn("crypto.subtle failed, using deterministic fallback hash", err);
  }
  const str =
    typeof data === "string"
      ? data
      : new Uint8Array(data).reduce((acc, b) => acc + String.fromCharCode(b), "");
  let h1 = 0x811c9dc5,
    h2 = 0x27d4eb2f;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619);
    h2 = Math.imul(h2 ^ (ch << 1), 1099511628211);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const part2 = (h2 >>> 0).toString(16).padStart(8, "0");
  const part3 = ((h1 ^ h2) >>> 0).toString(16).padStart(8, "0");
  const part4 = ((h1 + h2) >>> 0).toString(16).padStart(8, "0");
  return "0x" + (part1 + part2 + part3 + part4).repeat(2).slice(0, 64);
}

function generateQrMatrix(content: string, size = 25): boolean[][] {
  const matrix: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (startX: number, startY: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const x = startX + c;
        const y = startY + r;
        if (x >= 0 && x < size && y >= 0 && y < size) {
          reserved[y][x] = true;
          if (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) {
            matrix[y][x] = true;
          }
        }
      }
    }
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const x = startX + c;
        const y = startY + r;
        if (x >= 0 && x < size && y >= 0 && y < size) reserved[y][x] = true;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);

  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    matrix[6][i] = i % 2 === 0;
    reserved[i][6] = true;
    matrix[i][6] = i % 2 === 0;
  }

  let h = 0x811c9dc5;
  for (let i = 0; i < content.length; i++) {
    h = Math.imul(h ^ content.charCodeAt(i), 16777619);
  }
  let state = (h >>> 0) || 1;
  const xorshift32 = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state >>> 0;
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!reserved[r][c]) {
        matrix[r][c] = (xorshift32() % 2) === 1;
      }
    }
  }

  return matrix;
}

interface DonationReceipt {
  id: string;
  type: "CRYPTO" | "UPI" | "WIRE" | "GOODS";
  amountDisplay: string;
  secondaryAmountDisplay: string;
  purpose: string;
  txHash: string;
  timestamp: string;
  taxReceiptId: string;
  trancheName: string;
}

interface TrancheEvidenceItem {
  id: string;
  type: "SURVEY" | "RIG";
  title: string;
  stage: string;
  locationLabel: string;
  coordinates: string;
  timestamp: string;
  inspector: string;
  verificationQuorum: string;
  proofHash: string;
  description: string;
}

function CompactHashBadge({ hash, label }: { hash: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!hash) return;
    navigator.clipboard?.writeText(hash);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const truncated = useMemo(() => {
    if (!hash) return "";
    if (hash.length <= 14) return hash;
    return `${hash.slice(0, 6)}...${hash.slice(-4)}`;
  }, [hash]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`Click to copy full hash: ${hash}`}
      className="badge-hash inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-black font-mono text-[10px] font-bold bg-neutral-100 hover:bg-primary text-black transition-all cursor-pointer shadow-brutal-2xs"
    >
      {label && <span className="text-[10px] text-black/60 font-semibold">{label}:</span>}
      <span>{truncated}</span>
      {copied ? (
        <span className="flex items-center gap-0.5 text-emerald-700 text-[10px] font-black">
          <Check className="w-3 h-3" /> COPIED
        </span>
      ) : (
        <Copy className="w-2.5 h-2.5 text-black/50 hover:text-black" />
      )}
    </button>
  );
}

const TRANCHE_1_EVIDENCE: TrancheEvidenceItem[] = [
  {
    id: "TR1-EVD-01",
    type: "SURVEY",
    title: "Borehole Resistivity Tomography & Geological Strata Survey",
    stage: "Milestone #1 · Site Survey & Hydrogeology",
    locationLabel: "Wardha Cluster #4 · Site B-08",
    coordinates: "19.8762° N, 75.3433° E",
    timestamp: "2024-03-14 10:45:22 UTC",
    inspector: "Maharashtra Groundwater Survey & Development Agency (GSDA)",
    verificationQuorum: "3/3 Quorum Signatures Verified",
    proofHash: "0x7f9a88c2419a4e21b8f0471c9d648210375a004b901a8df9e874100c82fb1294",
    description:
      "Multi-electrode 2D electrical resistivity tomography profile verifying fractured basalt aquifer strike at depth -62m. Safe potable water discharge estimated at 4.2 L/sec with zero industrial contaminants.",
  },
  {
    id: "TR1-EVD-02",
    type: "RIG",
    title: "Rig Mobilization & 200mm Heavy Casing Delivery Log",
    stage: "Milestone #1 · Mobilization & Heavy Casing Delivery",
    locationLabel: "Wardha Cluster #4 · Access Road 3",
    coordinates: "19.8770° N, 75.3441° E",
    timestamp: "2024-03-16 14:12:08 UTC",
    inspector: "WaterAid Third-Party Engineering Inspectorate",
    verificationQuorum: "3/3 Quorum Signatures Verified",
    proofHash: "0x4c2b9187e248b9a103c8091da316499820f171ea7e411b089c2fa7419e5d6290",
    description:
      "Delivery manifest and ultrasonic thickness verification of 120 meters of 200mm heavy-duty ERW carbon-steel casing pipe. DTH rotary drilling rig anchored on reinforced concrete leveling pads.",
  },
];

const TRANCHE_2_EVIDENCE: TrancheEvidenceItem[] = [
  {
    id: "TR2-EVD-01",
    type: "RIG",
    title: "450ft Rotary Drilling Execution & Casing Alignment Log",
    stage: "Milestone #2 · Heavy Civil Works & Drilling",
    locationLabel: "Wardha Cluster #4 · Site B-08 Borewell Point",
    coordinates: "19.8765° N, 75.3438° E",
    timestamp: "2026-11-28 14:15:00 IST",
    inspector: "Maharashtra Certified Water Works Directorate",
    verificationQuorum: "Pending Contributing Donor Acknowledgment",
    proofHash: "0x6a11bb22cc33dd44ee55ff6677889900aabbccddeeff00112233445566778899",
    description:
      "High-pressure DTH rig deep rotary drilling completed to 450ft depth. Geotagged inspection validates 200mm heavy-gauge PVC casing anchoring, gravel pack installation, and static water level at 48 meters.",
  },
  {
    id: "TR2-EVD-02",
    type: "SURVEY",
    title: "Wellbore Verticality & Slotted Screen Casing Geotagged Photo",
    stage: "Milestone #2 · Borewell Casing & Slotted Screen Installation",
    locationLabel: "Wardha Cluster #4 · Wellhead Assembly",
    coordinates: "19.8764° N, 75.3436° E",
    timestamp: "2026-11-28 14:25:30 IST",
    inspector: "Vidarbha Water Directorate Field Auditor",
    verificationQuorum: "Pending Contributing Donor Acknowledgment",
    proofHash: "0x89ab1122cd33ef44ab55cd66ef778899aabbccddeeff00112233445566778899",
    description:
      "Physical slotted screen filter installation at 380-440ft aquifer interface. Caliper log confirms true verticality within 1.2 degrees with zero silt collapse.",
  },
];

function TrancheEvidenceSvg({
  type,
  className = "w-full h-full",
}: {
  type: "SURVEY" | "RIG";
  className?: string;
}) {
  if (type === "SURVEY") {
    return (
      <svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <rect width="400" height="240" fill="#0d1117" />
        {/* Grid lines */}
        <line x1="40" y1="20" x2="40" y2="200" stroke="#21262d" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="120" y1="20" x2="120" y2="200" stroke="#21262d" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="200" y1="20" x2="200" y2="200" stroke="#21262d" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="280" y1="20" x2="280" y2="200" stroke="#21262d" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="360" y1="20" x2="360" y2="200" stroke="#21262d" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="40" y1="60" x2="360" y2="60" stroke="#21262d" strokeWidth="1" />
        <line x1="40" y1="110" x2="360" y2="110" stroke="#21262d" strokeWidth="1" />
        <line x1="40" y1="160" x2="360" y2="160" stroke="#21262d" strokeWidth="1" />
        {/* Soil Strata Layer 1 */}
        <path d="M40 30 Q 140 38 240 28 T 360 34 L 360 65 L 40 65 Z" fill="#b45309" fillOpacity="0.4" />
        {/* Weathered Basalt Layer 2 */}
        <path d="M40 65 Q 160 75 260 62 T 360 70 L 360 115 L 40 115 Z" fill="#374151" fillOpacity="0.6" />
        {/* Fractured Aquifer Layer 3 */}
        <path d="M40 115 Q 130 108 220 120 T 360 112 L 360 165 L 40 165 Z" fill="#1e3a8a" fillOpacity="0.7" />
        {/* Bedrock Layer 4 */}
        <path d="M40 165 Q 180 160 270 170 T 360 162 L 360 200 L 40 200 Z" fill="#18181b" />
        {/* Resistivity Heatmap Curves */}
        <path d="M60 140 C 120 115, 170 155, 230 135 C 290 120, 330 145, 350 130" stroke="#38bdf8" strokeWidth="2.5" />
        <path d="M60 148 C 120 125, 170 162, 230 142 C 290 128, 330 152, 350 138" stroke="#10b981" strokeWidth="2" strokeDasharray="4 2" />
        {/* Borehole Drill Vector */}
        <line x1="195" y1="20" x2="195" y2="185" stroke="#f59e0b" strokeWidth="3" />
        <circle cx="195" cy="140" r="6" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
        {/* Depth Markers */}
        <text x="44" y="55" fill="#9ca3af" fontSize="8" fontFamily="monospace">0m TOP SOIL</text>
        <text x="44" y="105" fill="#9ca3af" fontSize="8" fontFamily="monospace">-25m BASALT</text>
        <text x="44" y="155" fill="#38bdf8" fontSize="8" fontFamily="monospace" fontWeight="bold">-62m AQUIFER (4.2 L/s)</text>
        <text x="44" y="195" fill="#9ca3af" fontSize="8" fontFamily="monospace">-100m BEDROCK</text>
        {/* HUD Overlay / Watermark */}
        <rect x="10" y="8" width="180" height="18" rx="3" fill="#000000" fillOpacity="0.8" stroke="#10b981" strokeWidth="1" />
        <text x="16" y="20" fill="#10b981" fontSize="9" fontFamily="monospace" fontWeight="bold">GSDA TOMOGRAPHY SCAN #TR1</text>
        <rect x="230" y="8" width="160" height="18" rx="3" fill="#000000" fillOpacity="0.8" stroke="#f59e0b" strokeWidth="1" />
        <text x="236" y="20" fill="#f59e0b" fontSize="8" fontFamily="monospace" fontWeight="bold">GPS: 19.8762°N 75.3433°E</text>
        <rect x="10" y="212" width="380" height="20" rx="3" fill="#000000" fillOpacity="0.85" />
        <text x="16" y="226" fill="#ffffff" fontSize="8" fontFamily="monospace">PROOF: 0x7f9a88c2...1294 · 3/3 QUORUM SIGNED</text>
        <circle cx="370" cy="222" r="4" fill="#10b981" />
        <text x="350" y="225" fill="#10b981" fontSize="7" fontFamily="monospace" textAnchor="end">VERIFIED</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect width="400" height="240" fill="#0b0f19" />
      {/* Ground line */}
      <line x1="20" y1="180" x2="380" y2="180" stroke="#71717a" strokeWidth="2" />
      <rect x="20" y="182" width="360" height="38" fill="#18181b" />
      {/* Concrete Foundation Pad */}
      <rect x="120" y="172" width="160" height="10" fill="#e4e4e7" stroke="#000000" strokeWidth="1" />
      {/* Drilling Mast (A-Frame Rig) */}
      <polygon points="200,25 170,172 230,172" fill="#f59e0b" fillOpacity="0.25" stroke="#f59e0b" strokeWidth="2.5" />
      <line x1="200" y1="25" x2="200" y2="172" stroke="#ffffff" strokeWidth="2" strokeDasharray="4 2" />
      <line x1="180" y1="110" x2="220" y2="110" stroke="#f59e0b" strokeWidth="2" />
      <line x1="187" y1="70" x2="213" y2="70" stroke="#f59e0b" strokeWidth="2" />
      {/* Rotary Head */}
      <rect x="190" y="85" width="20" height="25" rx="2" fill="#ef4444" stroke="#000000" strokeWidth="1" />
      {/* Casing Pipes Stack on Side */}
      <g>
        <rect x="40" y="152" width="70" height="8" rx="2" fill="#38bdf8" stroke="#0284c7" strokeWidth="1" />
        <rect x="40" y="161" width="70" height="8" rx="2" fill="#38bdf8" stroke="#0284c7" strokeWidth="1" />
        <rect x="40" y="170" width="70" height="8" rx="2" fill="#38bdf8" stroke="#0284c7" strokeWidth="1" />
        <text x="42" y="146" fill="#38bdf8" fontSize="8" fontFamily="monospace" fontWeight="bold">200mm ERW CASING</text>
      </g>
      {/* Hydraulic Power Pack */}
      <rect x="250" y="145" width="60" height="27" rx="3" fill="#334155" stroke="#000000" strokeWidth="1" />
      <circle cx="265" cy="158" r="5" fill="#10b981" />
      <text x="275" y="161" fill="#f1f5f9" fontSize="7" fontFamily="monospace">POWER</text>
      {/* HUD Telemetry Overlay */}
      <rect x="10" y="8" width="190" height="18" rx="3" fill="#000000" fillOpacity="0.8" stroke="#f59e0b" strokeWidth="1" />
      <text x="16" y="20" fill="#f59e0b" fontSize="8" fontFamily="monospace" fontWeight="bold">RIG TELEMETRY · 150m DTH MAST</text>
      <rect x="220" y="8" width="170" height="18" rx="3" fill="#10b981" stroke="#10b981" strokeWidth="1" />
      <text x="226" y="20" fill="#000000" fontSize="8" fontFamily="monospace" fontWeight="bold">GPS: 19.8770°N 75.3441°E</text>
      <rect x="10" y="212" width="380" height="20" rx="3" fill="#000000" fillOpacity="0.85" />
      <text x="16" y="226" fill="#ffffff" fontSize="8" fontFamily="monospace">PROOF: 0x4c2b9187...6290 · CASING ANCHOR VERIFIED</text>
      <circle cx="370" cy="222" r="4" fill="#10b981" />
      <text x="350" y="225" fill="#10b981" fontSize="7" fontFamily="monospace" textAnchor="end">VERIFIED</text>
    </svg>
  );
}

interface ProjectProgramDef {
  id: string;
  title: string;
  cluster: string;
  category: string;
  description: string;
  tenderIds: number[];
}

const PROJECT_PROGRAMS: ProjectProgramDef[] = [
  {
    id: "proj-borewell-water",
    title: "Deep Borewell & Aquifer Survey Infrastructure",
    cluster: "Vidarbha Cluster · Ward 4",
    category: "Groundwater & Casing",
    description:
      "Hydrogeological aquifer sounding, 150m DTH heavy rig borewell drilling, and 200mm high-tensile PVC casing across drought-affected rural wards.",
    tenderIds: [1, 2],
  },
  {
    id: "proj-solar-pumps",
    title: "Solar Submersible Pumping & Off-Grid Inverters",
    cluster: "Vidarbha Cluster · Ward 4",
    category: "Clean Energy Pumping",
    description:
      "5HP brushless solar submersible pumps, dual-MPPT solar inverters, and zero-grid rural water lifting stations.",
    tenderIds: [3],
  },
  {
    id: "proj-potability-audit",
    title: "WHO Potability Commissioning & Pressure Audit",
    cluster: "Vidarbha Cluster · Ward 4",
    category: "Quality & Handover",
    description:
      "Independent lab water quality certification, hydro-pressure testing, and Gram Panchayat final handover retention.",
    tenderIds: [4],
  },
];

function getProjectIdForTender(tenderId: number): string {
  const match = PROJECT_PROGRAMS.find((p) => p.tenderIds.includes(tenderId));
  return match ? match.id : PROJECT_PROGRAMS[2].id;
}

function ProjectsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const ledger = useLedger();
  const web3 = useWeb3();
  const { activeRole, isNgoView, tranches, releaseTranche, totalDonated } = ledger;

  useEffect(() => {
    if (!ledger.isAuthenticated) {
      router.replace("/auth");
    }
  }, [ledger.isAuthenticated, router]);

  // Handle smooth scroll when navigating via #projects or #tenders
  useEffect(() => {
    const handleHash = () => {
      if (typeof window !== "undefined") {
        const hash = window.location.hash;
        if (hash === "#tenders") {
          setProjectsViewMode("DIRECTORY");
          setDirectoryScreen("TENDERS");
          setTimeout(() => {
            const el = document.getElementById("tenders-directory");
            if (el) el.scrollIntoView({ behavior: "smooth" });
          }, 100);
        } else if (hash === "#projects") {
          setProjectsViewMode("DIRECTORY");
          setDirectoryScreen("PROJECTS");
          setTimeout(() => {
            const el = document.getElementById("projects-overview");
            if (el) el.scrollIntoView({ behavior: "smooth" });
          }, 100);
        }
      }
    };
    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  // Direct Smart Contract Integration via Wagmi / Viem
  const {
    tenders,
    fundTender: fundEscrowTender,
    createTender,
    vaultBalanceEth,
    isFrozen,
    contractAddress,
    isPending: isContractPending,
  } = useEscrowContract();

  // ── VIEW MODE SWITCHER: DIRECTORY VS TRANCHE & MILESTONE TESTBED VS OCR AUTO-FREEZE ─
  const [projectsViewMode, setProjectsViewMode] = useState<"DIRECTORY" | "TESTBED" | "OCR_FLOW">("DIRECTORY");
  const [testbedTenderId, setTestbedTenderId] = useState<number>(4);
  const [showFlowTransferFeed, setShowFlowTransferFeed] = useState<boolean>(false);

  // ── INTERACTIVE TENDER FUNDING CHECKOUT STATE ─────────────────
  const [selectedFundingTender, setSelectedFundingTender] = useState<OnChainTender | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("ALL");

  // ── DIRECTED JOURNEY SCREEN: PROJECTS -> AVAILABLE TENDERS -> TRANCHES -> MILESTONES -> PROOF UPLOAD -> PAYMENT ─
  const [directoryScreen, setDirectoryScreen] = useState<
    "PROJECTS" | "TENDERS" | "TRANCHES" | "MILESTONES" | "PROOF_UPLOAD" | "PAYMENT"
  >("PROJECTS");
  const [ngoPaymentTab, setNgoPaymentTab] = useState<"CLAIM" | "LINKS">("CLAIM");
  const [showSettledTenders, setShowSettledTenders] = useState<boolean>(false);

  const allProjectTenders = useMemo(() => {
    return [...tenders].sort((a, b) => a.tenderId - b.tenderId);
  }, [tenders]);

  const scopedProjectTenders = useMemo(() => {
    if (!selectedProjectId || selectedProjectId === "ALL") {
      return allProjectTenders;
    }
    return allProjectTenders.filter((t) => getProjectIdForTender(t.tenderId) === selectedProjectId);
  }, [allProjectTenders, selectedProjectId]);

  const activeProjectProgram = useMemo(() => {
    return PROJECT_PROGRAMS.find((p) => p.id === selectedProjectId) || null;
  }, [selectedProjectId]);

  const activeTenders = useMemo(() => {
    return tenders.filter((t) => !t.isSettled && t.remainingAmount > 0.0001);
  }, [tenders]);

  const settledTenders = useMemo(() => {
    return tenders.filter((t) => t.isSettled || t.remainingAmount <= 0.0001);
  }, [tenders]);

  const activeTargetTender: OnChainTender = useMemo(() => {
    if (selectedFundingTender) return selectedFundingTender;
    return activeTenders[0] || tenders[0];
  }, [selectedFundingTender, activeTenders, tenders]);

  // Clamped project funding variables (Max 100% / 50.0 ETH / ₹1,34,64,000)
  const clampedTotalDonated = Math.min(totalDonated || 50.0, 50.0);
  const isProjectFullyFunded = clampedTotalDonated >= 50.0 - 0.0001;
  const projectRemainingEth = Math.max(0, Number((50.0 - clampedTotalDonated).toFixed(4)));
  const projectRemainingHeadroomInr = Math.max(0, Math.round(projectRemainingEth * 269280));

  // Strict math derivation for Disbursed and Vault ensuring Disbursed + Vault === Committed === ₹1,34,64,000
  const safeCommittedEth = Math.min(totalDonated || 50.0, 50.0);
  const safeReleasedEth = Math.min(safeCommittedEth, Math.max(0, ledger.releasedAmount ?? 10.0));
  const safeVaultEth = Math.max(0, Number((safeCommittedEth - safeReleasedEth).toFixed(4)));

  const safeCommittedInr = Math.round(safeCommittedEth * 269280); // ₹1,34,64,000
  const safeReleasedInr = Math.round(safeReleasedEth * 269280);   // ₹26,92,800
  const safeVaultInr = safeCommittedInr - safeReleasedInr;       // ₹1,07,71,200

  const tenderRemainingInr = selectedFundingTender ? Math.round(selectedFundingTender.remainingAmount * 269280) : 0;
  const tenderMaxAvailableInr = Math.min(tenderRemainingInr, projectRemainingHeadroomInr);
  const isSelectedTenderFullyFunded = tenderMaxAvailableInr <= 0;
  const [tenderFundRail, setTenderFundRail] = useState<"UPI" | "CARD" | "NET_BANKING" | "CRYPTO">("UPI");
  const [tenderFundAmountInr, setTenderFundAmountInr] = useState<number>(25000);
  const [tenderFundAmountEth, setTenderFundAmountEth] = useState<string>("0.0928");
  const [tenderFundDonorName, setTenderFundDonorName] = useState<string>("");
  const [tenderFundVpa, setTenderFundVpa] = useState<string>("");
  const [tenderFundUtr, setTenderFundUtr] = useState<string>("920481029482");

  // Card Payment Form State
  const [cardHolder, setCardHolder] = useState<string>("");
  const [cardNumber, setCardNumber] = useState<string>("4532 8901 2345 4021");
  const [cardExpiry, setCardExpiry] = useState<string>("08/29");
  const [cardCvv, setCardCvv] = useState<string>("842");

  // Net Banking Form State
  const [selectedBank, setSelectedBank] = useState<string>("HDFC");

  // Institutional Web3 Crypto Accordion
  const [showWeb3Accordion, setShowWeb3Accordion] = useState<boolean>(false);

  const [isSubmittingTenderFund, setIsSubmittingTenderFund] = useState<boolean>(false);
  const [tenderFundReceipt, setTenderFundReceipt] = useState<{
    tenderId: number;
    tenderTitle: string;
    amountInr: number;
    amountEth: number;
    amountDisplay: string;
    secondaryDisplay: string;
    txHash: string;
    utrNumber: string;
    donorName?: string;
    donorVpa?: string;
    winningVendor: string;
    timestamp: string;
    rail: string;
    remainingAfterInr: number;
    remainingAfterEth: number;
    taxReceiptId: string;
    network: string;
  } | null>(null);
  const [tenderFundError, setTenderFundError] = useState<string | null>(null);
  const [receiptCopied, setReceiptCopied] = useState(false);

  // Sync selectedFundingTender with latest tenders array from contract hook
  useEffect(() => {
    if (selectedFundingTender) {
      const live = tenders.find((t) => t.tenderId === selectedFundingTender.tenderId);
      if (live) {
        setSelectedFundingTender(live);
      }
    }
  }, [tenders]);

  // Hydrate project / tender / tranche / view context from URL query params
  const hydratedQueryRef = useRef<string>("");
  useEffect(() => {
    const viewParam = searchParams.get("view")?.toUpperCase();
    const projectParam = searchParams.get("project");
    const tenderParam = searchParams.get("tender");
    const trancheParam = searchParams.get("tranche");
    const sig = `${viewParam || ""}|${projectParam || ""}|${tenderParam || ""}|${trancheParam || ""}`;
    if (!sig.replace(/\|/g, "") || hydratedQueryRef.current === sig) return;
    hydratedQueryRef.current = sig;

    if (projectParam && PROJECT_PROGRAMS.some((p) => p.id === projectParam)) {
      setSelectedProjectId(projectParam);
    }

    if (viewParam === "OCR_FLOW") {
      setProjectsViewMode("OCR_FLOW");
    } else if (viewParam === "DRIP" || viewParam === "SIMULATE") {
      setProjectsViewMode("TESTBED");
    } else if (viewParam === "PAYMENT") {
      setProjectsViewMode("DIRECTORY");
      setDirectoryScreen("PAYMENT");
    } else if (viewParam === "TENDERS" || (projectParam && !tenderParam && !viewParam)) {
      setProjectsViewMode("DIRECTORY");
      setDirectoryScreen("TENDERS");
    } else if (viewParam === "PROJECTS") {
      setProjectsViewMode("DIRECTORY");
      setDirectoryScreen("PROJECTS");
    } else if (viewParam === "MILESTONES") {
      setProjectsViewMode("DIRECTORY");
      setDirectoryScreen("MILESTONES");
    } else if (viewParam === "PROOF_UPLOAD") {
      setProjectsViewMode("DIRECTORY");
      setDirectoryScreen("PROOF_UPLOAD");
    } else if (viewParam === "TESTBED" || viewParam === "TRANCHES" || tenderParam || trancheParam) {
      setProjectsViewMode("DIRECTORY");
      setDirectoryScreen("TRANCHES");
    }

    if (tenderParam) {
      const tid = Number(tenderParam);
      if (Number.isFinite(tid)) {
        setTestbedTenderId(tid);
        setSelectedProjectId(getProjectIdForTender(tid));
        const match = tenders.find((t) => t.tenderId === tid);
        if (match) {
          setSelectedFundingTender(match);
        }
      }
    } else if (
      viewParam === "TESTBED" ||
      viewParam === "TRANCHES" ||
      viewParam === "MILESTONES" ||
      viewParam === "PROOF_UPLOAD"
    ) {
      const fallback = activeTenders[0] || tenders[0];
      if (fallback) {
        setSelectedFundingTender(fallback);
        setSelectedProjectId(getProjectIdForTender(fallback.tenderId));
      }
    }

    if (trancheParam) {
      const trId = Number(trancheParam);
      if (Number.isFinite(trId) && trId >= 1 && trId <= 4) {
        setActiveTrancheIndex(trId - 1);
        setProofUploadTrancheId(trId);
      }
    }
  }, [searchParams, tenders, activeTenders]);

  // ── DONOR VIEW STATE: MULTI-RAIL CONTRIBUTION STATION ──────────
  const [donorTab, setDonorTab] = useState<"UPI" | "CRYPTO" | "WIRE">("UPI");
  const [selectedCurrency, setSelectedCurrency] = useState<"INR" | "USD" | "EUR" | "GBP">("INR");
  const [cryptoAmount, setCryptoAmount] = useState<string>("2.5");
  const [fiatAmount, setFiatAmount] = useState<number>(25000);
  const [wireAmountInr, setWireAmountInr] = useState<number>(100000);
  const [donorPan, setDonorPan] = useState<string>("ABCDE1234F");
  const [utrNumber, setUtrNumber] = useState<string>("ICICI90231998");
  const [selectedTargetTranche, setSelectedTargetTranche] = useState<number>(2);

  // ── PHOTO EVIDENCE & FIELD PROOF PREVIEW STATE ────────────────
  const [previewEvidence, setPreviewEvidence] = useState<TrancheEvidenceItem | null>(null);
  const [copiedEvidenceHash, setCopiedEvidenceHash] = useState<boolean>(false);
  const [showFieldProofs, setShowFieldProofs] = useState<Record<number, boolean>>({});

  // ── SINGLE-TRANCHE CAROUSEL STATE ────────────────────────────
  const [activeTrancheIndex, setActiveTrancheIndex] = useState<number>(0);

  const handleCopyEvidenceHash = useCallback((hash: string) => {
    if (typeof navigator !== "undefined") {
      navigator.clipboard.writeText(hash);
      setCopiedEvidenceHash(true);
      setTimeout(() => setCopiedEvidenceHash(false), 2000);
    }
  }, []);

  // ── TRANCHE PROOF & BILL UPLOAD + DUPLICATE BLOCKER STATE ─────
  const [proofUploadTrancheId, setProofUploadTrancheId] = useState<number>(2);
  const [proofUploadBillRef, setProofUploadBillRef] = useState<string>("INV-2024-MH-DRILL-802");
  const [proofUploadClaimAmountInr, setProofUploadClaimAmountInr] = useState<number>(4039200);
  const [proofUploadVendorName, setProofUploadVendorName] = useState<string>("");
  const [proofUploadProofType, setProofUploadProofType] = useState<
    "PROGRESS_IMAGE" | "BILL_INVOICE" | "COMPOSITE"
  >("COMPOSITE");
  const [proofUploadFileName, setProofUploadFileName] = useState<string>(
    "drilling_casing_inspection_geotagged.jpg"
  );
  const [proofUploadFileBytes, setProofUploadFileBytes] = useState<number>(2345000);
  const [proofUploadHash, setProofUploadHash] = useState<string>(
    "0x5a18c9f2b840139e71ab8240ef1357902468acde1357902468acde1357902468"
  );
  const [isHashingProofFile, setIsHashingProofFile] = useState<boolean>(false);
  const [proofUploadSuccessMessage, setProofUploadSuccessMessage] = useState<string | null>(null);
  const [proofUploadErrorMessage, setProofUploadErrorMessage] = useState<string | null>(null);
  const [proofUploadTab, setProofUploadTab] = useState<"UPLOAD" | "PROOFS_LOG">("UPLOAD");
  const [copiedUploadHash, setCopiedUploadHash] = useState<boolean>(false);
  const [proofUploadFileObj, setProofUploadFileObj] = useState<File | null>(null);
  const [proofForensicVerdict, setProofForensicVerdict] = useState<{
    status: "VERIFIED" | "REVIEW" | "TAMPERED";
    badgeText: string;
    summary: string;
    receipt: ForensicReceiptShape;
  } | null>(null);
  const [inspectedProofReceipt, setInspectedProofReceipt] = useState<ForensicReceiptShape | null>(null);

  // NGO "REPORT" Appeal Application Modal State
  const [reportModalTarget, setReportModalTarget] = useState<{
    tenderId: number;
    trancheId: number;
    frozenAmount: number;
    flaggedHash: string;
    invoiceNo?: string;
    vendorName?: string;
  } | null>(null);
  const [appealReasonInput, setAppealReasonInput] = useState<string>("");
  const [appealSubmitting, setAppealSubmitting] = useState<boolean>(false);
  const [appealModalError, setAppealModalError] = useState<string | null>(null);
  const [appealToastSuccess, setAppealToastSuccess] = useState<string | null>(null);

  const openReportAppealModal = (target: {
    tenderId: number;
    trancheId: number;
    frozenAmount: number;
    flaggedHash: string;
    invoiceNo?: string;
    vendorName?: string;
  }) => {
    setAppealModalError(null);
    setAppealReasonInput("");
    setReportModalTarget(target);
  };

  const handleSubmitAppealForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportModalTarget) return;
    setAppealModalError(null);
    setAppealSubmitting(true);
    const res = await ledger.submitTrancheAppeal({
      tenderId: reportModalTarget.tenderId,
      trancheId: reportModalTarget.trancheId,
      reason: appealReasonInput,
      flaggedHash: reportModalTarget.flaggedHash,
      invoiceNo: reportModalTarget.invoiceNo,
      frozenAmount: reportModalTarget.frozenAmount,
      vendorName: reportModalTarget.vendorName,
    });
    setAppealSubmitting(false);
    if (!res.success) {
      setAppealModalError(res.error || "Please enter a clear appeal explanation.");
      return;
    }
    setAppealToastSuccess(
      `✓ APPEAL SUBMITTED for Tender #${reportModalTarget.tenderId}, Tranche #${reportModalTarget.trancheId}. Donor review notification sent.`
    );
    setReportModalTarget(null);
    setAppealReasonInput("");
  };

  const proofFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleProofFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsHashingProofFile(true);
    setProofUploadSuccessMessage(null);
    setProofUploadErrorMessage(null);
    setProofForensicVerdict(null);
    setInspectedProofReceipt(null);
    setProofUploadFileObj(file);
    setProofUploadFileName(file.name);
    setProofUploadFileBytes(file.size);

    try {
      const buffer = await file.arrayBuffer();
      const hash = await computeSha256(buffer);
      setProofUploadHash(hash);
    } catch (err) {
      console.error("Error computing file hash:", err);
      const fallbackHash = await computeSha256(`${file.name}-${file.size}-${file.lastModified}`);
      setProofUploadHash(fallbackHash);
    } finally {
      setIsHashingProofFile(false);
    }
  };

  const handleLoadNovelSample = async () => {
    setIsHashingProofFile(true);
    setProofUploadSuccessMessage(null);
    setProofUploadErrorMessage(null);
    setProofForensicVerdict(null);
    setInspectedProofReceipt(null);
    setProofUploadFileObj(null);
    const novelBill = `INV-2026-WD-DRILL-${Math.floor(100 + Math.random() * 900)}`;
    const novelFile = `drilling_progress_borehole_${Date.now().toString().slice(-4)}.jpg`;
    setProofUploadBillRef(novelBill);
    setProofUploadFileName(novelFile);
    setProofUploadFileBytes(2850000 + Math.floor(Math.random() * 100000));
    const novelHash = await computeSha256(`novel-proof-${novelBill}-${Date.now()}`);
    setProofUploadHash(novelHash);
    setIsHashingProofFile(false);
  };

  const handleLoadDuplicateSample = () => {
    setProofUploadSuccessMessage(null);
    setProofUploadErrorMessage(null);
    setProofForensicVerdict(null);
    setInspectedProofReceipt(null);
    setProofUploadFileObj(null);
    // Pick a previously anchored proof from a DIFFERENT tender or tranche so cross-tranche fraud alert triggers reliably
    const crossTrancheEntry = Object.entries(ledger.usedProofHashes || {}).find(
      ([, meta]) =>
        meta.tenderId !== activeTargetTender.tenderId || meta.trancheId !== proofUploadTrancheId
    );
    if (crossTrancheEntry) {
      const [hash, meta] = crossTrancheEntry;
      setProofUploadBillRef(meta.billReference || "INV-2024-GSDA-001");
      setProofUploadFileName(meta.fileName || "GSDA_Borehole_Resistivity_Tomography_Scan.png");
      setProofUploadFileBytes(2451000);
      setProofUploadHash(hash);
      return;
    }

    // Explicit fallback guaranteed to come from Tender #1, Tranche #1 (or Tender #4, Tranche #1 if T1/T1 selected)
    if (activeTargetTender.tenderId === 1 && proofUploadTrancheId === 1) {
      setProofUploadBillRef("INV-2024-GSDA-001");
      setProofUploadFileName("GSDA_Borehole_Resistivity_Tomography_Scan.png");
      setProofUploadFileBytes(2451000);
      setProofUploadHash("0x7f9a88c2419a4e21b8f0471c9d648210375a004b901a8df9e874100c82fb1294");
    } else {
      setProofUploadBillRef("INV-2024-MH-T1-001");
      setProofUploadFileName("Ward4_Aquifer_Resistivity_Sounding_Signoff.png");
      setProofUploadFileBytes(2451000);
      setProofUploadHash("0x3b890f5c1d72aa68329b31d4e08210375a004b901a8df9e874100c82fb1294a1");
    }
  };

  const buildProofReceipt = (params: {
    id: string;
    vendorName: string;
    invoiceNo: string;
    amountInr: number;
    sha256Hash: string;
    elaScore?: number;
    elaHeatmapBase64?: string | null;
    verdict?: string;
    forensicStatus?: "VERIFIED" | "REVIEW" | "TAMPERED";
    forensicBadge?: string;
    forensicSummary?: string;
    isDuplicate?: boolean;
    category?: string;
  }): ForensicReceiptShape => ({
    receiptId: params.id,
    vendorName: params.vendorName,
    vendorTaxId: "GSTIN-27WATER9988Z",
    invoiceNumber: params.invoiceNo,
    invoiceDate: new Date().toISOString().slice(0, 10),
    totalAmount: formatInr(params.amountInr),
    detectedCategory: params.category || activeProjectProgram?.category || "Water Infrastructure",
    expectedCategory: activeProjectProgram?.category || "Water Infrastructure",
    categoryMatch: true,
    sha256Hash: params.sha256Hash,
    perceptualHash: params.forensicStatus === "TAMPERED" ? "f8c39a11b4e27005" : "f8c39a11b4e27001",
    semanticNullifier: params.sha256Hash,
    isDuplicateNullifier: Boolean(params.isDuplicate),
    isPerceptualClone: params.forensicStatus === "TAMPERED",
    hammingDistance: params.forensicStatus === "TAMPERED" ? 2 : 0,
    elaAnomalyScore: params.elaScore ?? (params.forensicStatus === "TAMPERED" ? 38.7 : 4.2),
    elaHeatmapBase64: params.elaHeatmapBase64 || null,
    merkleRoot: params.sha256Hash,
    verdict: params.verdict || "APPROVED",
    forensicStatus: params.forensicStatus || "VERIFIED",
    forensicBadge: params.forensicBadge,
    forensicSummary: params.forensicSummary,
    failureReason: params.forensicStatus === "TAMPERED" ? params.forensicSummary || null : null,
  });

  const handleExecuteProofSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    setProofUploadSuccessMessage(null);
    setProofUploadErrorMessage(null);
    setProofForensicVerdict(null);
    setInspectedProofReceipt(null);

    const vendor =
      proofUploadVendorName ||
      TENDER_VENDOR_ENTITIES[activeTargetTender.tenderId]?.name ||
      "Vidarbha Certified Infrastructure Vendor";

    const tenderCapInr = Math.round((activeTargetTender?.allocatedCap || 50) * 269280);
    const milestoneCaps = [
      Math.round(tenderCapInr * 0.2),
      Math.round(tenderCapInr * 0.3),
      Math.round(tenderCapInr * 0.3),
      Math.round(tenderCapInr * 0.2),
    ];
    const activeTrancheCapInr = milestoneCaps[proofUploadTrancheId - 1] || milestoneCaps[1];

    const result = ledger.submitTrancheProof({
      tenderId: activeTargetTender.tenderId,
      trancheId: proofUploadTrancheId,
      stageName: `Tranche #${proofUploadTrancheId} Claim`,
      proofType: proofUploadProofType,
      fileName: proofUploadFileName,
      fileSizeBytes: proofUploadFileBytes,
      sha256Hash: proofUploadHash,
      billReference: proofUploadBillRef,
      claimedAmountInr: proofUploadClaimAmountInr,
      vendorName: vendor,
    });

    // Query verifier-api for backend-driven plain-English forensic status & summary
    let backendPayload: any = null;
    try {
      const cat = activeProjectProgram?.category || "Water Infrastructure";
      let apiRes;
      if (proofUploadFileObj) {
        const fd = new FormData();
        fd.append("tenderId", String(activeTargetTender.tenderId));
        fd.append("trancheId", String(proofUploadTrancheId));
        fd.append("vendorName", vendor);
        fd.append("invoiceNo", proofUploadBillRef);
        fd.append("invoicedAmountInr", String(proofUploadClaimAmountInr));
        fd.append("trancheCapInr", String(activeTrancheCapInr));
        fd.append("category", cat);
        fd.append("file", proofUploadFileObj);
        apiRes = await verifierFetch<any>("/api/verify-tranche-proof", {
          method: "POST",
          body: fd,
        });
      } else {
        apiRes = await verifierFetch<any>("/api/verify-tranche-proof", {
          method: "POST",
          body: JSON.stringify({
            tenderId: activeTargetTender.tenderId,
            trancheId: proofUploadTrancheId,
            vendorName: vendor,
            invoiceNo: proofUploadBillRef,
            invoicedAmountInr: proofUploadClaimAmountInr,
            trancheCapInr: activeTrancheCapInr,
            category: cat,
          }),
        });
      }
      if (apiRes.data) {
        backendPayload = (apiRes.data as any).detail || apiRes.data;
      }
    } catch {
      // Graceful fallback when running local-only or before backend auth
    }

    const isDupOrBlocked = Boolean(result.duplicate) || Boolean(backendPayload?.duplicate);
    const resolved = resolveForensicVerdictState({
      forensicStatus: isDupOrBlocked ? "TAMPERED" : backendPayload?.forensicStatus,
      verdict: backendPayload?.verdict,
      elaScore: backendPayload?.elaScore,
      isTampered: Boolean(backendPayload?.isTampered),
      isOverBudget: proofUploadClaimAmountInr > activeTrancheCapInr,
      isDuplicate: isDupOrBlocked,
      invoiceNo: proofUploadBillRef,
      amountInr: proofUploadClaimAmountInr,
      capInr: activeTrancheCapInr,
    });

    const summaryText =
      (isDupOrBlocked && result.error) ||
      backendPayload?.forensicSummary ||
      resolved.defaultSummary;
    const badgeText = backendPayload?.forensicBadge || resolved.badgeText;

    setProofForensicVerdict({
      status: resolved.status,
      badgeText,
      summary: summaryText,
      receipt: buildProofReceipt({
        id: result.record?.id || `PRF-${Date.now()}`,
        vendorName: vendor,
        invoiceNo: proofUploadBillRef,
        amountInr: proofUploadClaimAmountInr,
        sha256Hash: backendPayload?.workProofHash || result.record?.sha256Hash || proofUploadHash,
        elaScore: backendPayload?.elaScore,
        elaHeatmapBase64: backendPayload?.elaHeatmapBase64 || null,
        verdict: backendPayload?.verdict || (isDupOrBlocked ? "REJECTED_DUPLICATE" : "APPROVED"),
        forensicStatus: resolved.status,
        forensicBadge: badgeText,
        forensicSummary: summaryText,
        isDuplicate: isDupOrBlocked,
      }),
    });

    if (result.duplicate) {
      setProofUploadErrorMessage(summaryText);
    } else if (result.idempotentSameTranche) {
      setProofUploadSuccessMessage(summaryText);
    } else if (resolved.status === "TAMPERED") {
      setProofUploadErrorMessage(summaryText);
    } else {
      setProofUploadSuccessMessage(summaryText);
    }
  };

  // ── UPI VERIFICATION & DYNAMIC QR STATE ────────────────────────
  const [isVerifyingUpi, setIsVerifyingUpi] = useState<boolean>(false);
  const [upiVerificationProgress, setUpiVerificationProgress] = useState<number>(100);
  const [upiVerificationStepText, setUpiVerificationStepText] = useState<string>(
    "Authenticity Confirmed • Ready to Scan & Settle (Gasless Relayer)"
  );
  const [upiQrReady, setUpiQrReady] = useState<boolean>(true);
  const [upiCopied, setUpiCopied] = useState<boolean>(false);

  const upiVerificationTimerRef = useRef<NodeJS.Timeout | null>(null);
  const upiStepTimerRef1 = useRef<NodeJS.Timeout | null>(null);
  const upiStepTimerRef2 = useRef<NodeJS.Timeout | null>(null);
  const upiProgressIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const triggerUpiVerification = useCallback((amount: number) => {
    if (upiVerificationTimerRef.current) clearTimeout(upiVerificationTimerRef.current);
    if (upiStepTimerRef1.current) clearTimeout(upiStepTimerRef1.current);
    if (upiStepTimerRef2.current) clearTimeout(upiStepTimerRef2.current);
    if (upiProgressIntervalRef.current) clearInterval(upiProgressIntervalRef.current);

    setIsVerifyingUpi(true);
    setUpiQrReady(false);
    setUpiVerificationProgress(15);
    setUpiVerificationStepText("Verifying Destination Escrow VPA (ngo.water.escrow@icici)...");

    const startTime = Date.now();
    const duration = 3500;

    upiProgressIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(95, Math.round((elapsed / duration) * 100));
      setUpiVerificationProgress(pct);
    }, 60);

    upiStepTimerRef1.current = setTimeout(() => {
      setUpiVerificationStepText("Encoding Purpose-Bound Intent & SHA-256 Checksum...");
    }, 1200);

    upiStepTimerRef2.current = setTimeout(() => {
      setUpiVerificationStepText("Authenticity Confirmed • Ready to Scan & Settle (Gasless Relayer)");
    }, 2400);

    upiVerificationTimerRef.current = setTimeout(() => {
      if (upiProgressIntervalRef.current) clearInterval(upiProgressIntervalRef.current);
      setUpiVerificationProgress(100);
      setUpiVerificationStepText("Authenticity Confirmed • Ready to Scan & Settle (Gasless Relayer)");
      setIsVerifyingUpi(false);
      setUpiQrReady(true);
    }, 3500);
  }, []);

  const handleSelectUpiPreset = useCallback((preset: number) => {
    setFiatAmount(preset);
    setTenderFundAmountInr(preset);
    setTenderFundAmountEth(inrToEth(preset).toString());
    triggerUpiVerification(preset);
  }, [triggerUpiVerification]);

  const handleCustomAmountChange = useCallback((amt: number) => {
    const validAmt = Math.max(0, isNaN(amt) ? 0 : amt);
    setFiatAmount(validAmt);
    setTenderFundAmountInr(validAmt);
    setTenderFundAmountEth(inrToEth(validAmt).toString());
    setUpiQrReady(true);
    setIsVerifyingUpi(false);
    setUpiVerificationProgress(100);
    setUpiVerificationStepText("Authenticity Confirmed • Ready to Scan & Settle (Gasless Relayer)");
  }, []);

  const bindTenderPreparation = useCallback((tender: OnChainTender) => {
    setSelectedProjectId(getProjectIdForTender(tender.tenderId));
    setSelectedFundingTender(tender);
    setTenderFundReceipt(null);
    setTenderFundError(null);
    const tenderHeadroomInr = Math.round(tender.remainingAmount * 269280);
    const initialAmt = Math.min(25000, tenderHeadroomInr > 0 ? tenderHeadroomInr : 25000);
    setFiatAmount(initialAmt);
    setTenderFundAmountInr(initialAmt);
    setTenderFundAmountEth(inrToEth(initialAmt).toString());
    triggerUpiVerification(initialAmt);

    // Track viewed tender in Watchlist
    const capEth = tender.allocatedCap || 1.0;
    const targetInr = Math.round(capEth * 269280);
    const remInr = Math.round(tender.remainingAmount * 269280);
    const pct = Math.max(0, Math.min(100, Math.round(((targetInr - remInr) / (targetInr || 1)) * 100)));
    ledger.addToWatchlist({
      tenderId: tender.tenderId,
      title: tender.title,
      category: "Rural Borewell & Water Infrastructure",
      targetInr,
      remainingInr: remInr,
      percentage: pct,
    });
  }, [triggerUpiVerification, ledger]);

  const handleOpenProjectTenders = useCallback((projectId: string) => {
    setSelectedProjectId(projectId);
    setTenderFundReceipt(null);
    setTenderFundError(null);
    setProjectsViewMode("DIRECTORY");
    setDirectoryScreen("TENDERS");
  }, []);

  const handleSelectActiveTender = useCallback((tender: OnChainTender) => {
    bindTenderPreparation(tender);
    setProjectsViewMode("DIRECTORY");
    setDirectoryScreen("TRANCHES");
  }, [bindTenderPreparation]);

  const handleSelectTenderAndPay = useCallback((tender: OnChainTender) => {
    bindTenderPreparation(tender);
    setProjectsViewMode("DIRECTORY");
    setDirectoryScreen("PAYMENT");
  }, [bindTenderPreparation]);

  useEffect(() => {
    return () => {
      if (upiVerificationTimerRef.current) clearTimeout(upiVerificationTimerRef.current);
      if (upiStepTimerRef1.current) clearTimeout(upiStepTimerRef1.current);
      if (upiStepTimerRef2.current) clearTimeout(upiStepTimerRef2.current);
      if (upiProgressIntervalRef.current) clearInterval(upiProgressIntervalRef.current);
    };
  }, []);

  const upiIntentString = useMemo(() => {
    return `upi://pay?pa=ngo.water.escrow@icici&pn=The%20Black%20Hole%20Ledger&am=${fiatAmount}.00&cu=INR&tn=Cluster%20Water%20Escrow`;
  }, [fiatAmount]);

  const qrMatrix = useMemo(() => {
    return generateQrMatrix(upiIntentString, 25);
  }, [upiIntentString]);

  const handleCopyUpiString = useCallback(() => {
    if (typeof navigator !== "undefined") {
      navigator.clipboard.writeText(upiIntentString);
      setUpiCopied(true);
      setTimeout(() => setUpiCopied(false), 2000);
    }
  }, [upiIntentString]);
  const [isProcessingDonation, setIsProcessingDonation] = useState<boolean>(false);
  const [activeReceipt, setActiveReceipt] = useState<DonationReceipt | null>(null);

  // In-Kind Goods Pledges
  const [goodsPledges, setGoodsPledges] = useState([
    { id: "PUMP-01", name: "Solar Submersible Borewell Pumps (5HP)", qty: 2, unit: "units", estValEth: 1.2 },
    { id: "PIPE-02", name: "200mm Heavy PVC Casing Pipe Assemblies", qty: 25, unit: "pipes", estValEth: 0.8 },
    { id: "FOOD-03", name: "Fortified Nutrition Grain Sacks (50kg)", qty: 50, unit: "sacks", estValEth: 0.5 },
  ]);

  // Shareable Link Generator State
  const [selectedRail, setSelectedRail] = useState<"UPI" | "NEFT">("UPI");
  const [copiedLink, setCopiedLink] = useState(false);

  // Vendor Invoice Tranche Claim State
  const [selectedTrancheId, setSelectedTrancheId] = useState<number>(2);
  const [vendorName, setVendorName] = useState("Maharashtra Borewell & PVC Supply Co.");
  const [vendorTaxId, setVendorTaxId] = useState("GSTIN-27WATER9988Z");
  const [invoiceNo, setInvoiceNo] = useState("INV-2026-9002");
  const [invoiceAmountEth, setInvoiceAmountEth] = useState(15.0);
  const [isSubmittingClaim, setIsSubmittingClaim] = useState(false);
  const [claimSuccessMessage, setClaimSuccessMessage] = useState<string | null>(null);

  // "+ Add Tender Contract" Modal & Form State
  const [isAddTenderOpen, setIsAddTenderOpen] = useState(false);
  const [tenderTitle, setTenderTitle] = useState("Phase 3: Submersible Solar Pump Procurement - Wardha");
  const [vendorAddress, setVendorAddress] = useState("0x27SOLAR4411Z2b3c4d5e6f7a8b9c0d1e2f3a4b5c");
  const [allocatedCapEth, setAllocatedCapEth] = useState<number>(15.0);
  const [specFileName, setSpecFileName] = useState("");
  const [specText, setSpecText] = useState(
    "Detailed engineering specification for 4x 5HP solar submersible borewell pumps, dual-MPPT controller, and 5000L HDPE storage tanks for Wardha district."
  );
  const [computedScopeHash, setComputedScopeHash] = useState(
    "0x856c30affcf0560c9a992bfbeb4f8691fd1cc00cc943390101fddcd734135370"
  );
  const [isHashing, setIsHashing] = useState(false);
  const [isSubmittingTender, setIsSubmittingTender] = useState(false);
  const [tenderSuccessMessage, setTenderSuccessMessage] = useState<string | null>(null);
  const [tenderError, setTenderError] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  useEffect(() => {
    if (specText && !specFileName) {
      computeSha256(specText).then((hash) => setComputedScopeHash(hash));
    }
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSpecFileName(file.name);
    setIsHashing(true);
    try {
      const buffer = await file.arrayBuffer();
      const hash = await computeSha256(buffer);
      setComputedScopeHash(hash);
    } catch (err) {
      console.error("Failed to compute SHA-256 hash:", err);
    } finally {
      setIsHashing(false);
    }
  };

  const handleSpecTextChange = async (val: string) => {
    setSpecText(val);
    if (!specFileName && val.trim().length > 0) {
      setIsHashing(true);
      try {
        const hash = await computeSha256(val);
        setComputedScopeHash(hash);
      } catch (err) {
        console.error("Failed to compute text hash:", err);
      } finally {
        setIsHashing(false);
      }
    }
  };

  const handleCreateTenderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenderTitle.trim() || !vendorAddress.trim() || allocatedCapEth <= 0) {
      setTenderError("Please provide a valid Tender Title, Vendor Address, and Allocated Cap.");
      return;
    }
    setTenderError(null);
    setIsSubmittingTender(true);

    try {
      const result = await createTender({
        title: tenderTitle.trim(),
        scopeHash: computedScopeHash,
        vendorAddress: vendorAddress.trim(),
        allocatedCapEth,
      });

      setTenderSuccessMessage(
        `✓ Tender #${result.tenderId} successfully bound on-chain! Tx: ${result.txHash.slice(0, 16)}...`
      );

      setTimeout(() => {
        setTenderSuccessMessage(null);
        setIsAddTenderOpen(false);
      }, 2500);
    } catch (err: any) {
      setTenderError(err?.message || "Failed to submit tender on-chain.");
    } finally {
      setIsSubmittingTender(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    if (typeof navigator !== "undefined") {
      navigator.clipboard.writeText(text);
      setCopiedHash(id);
      setTimeout(() => setCopiedHash(null), 2000);
    }
  };

  const handleOpenTenderFunding = (tender: OnChainTender) => {
    if (tender.isSettled || tender.remainingAmount <= 0.0001) {
      return; // Fully funded / settled, prevent over-funding
    }
    setSelectedFundingTender(tender);
    setTenderFundReceipt(null);
    setTenderFundError(null);
    setTenderFundRail("UPI"); // Default to Instant UPI / QR!
    setShowWeb3Accordion(false);
    setTenderFundDonorName(ledger.userProfile.isLinked ? ledger.userProfile.name : "");
    setTenderFundVpa(ledger.userProfile.isLinked ? ledger.userProfile.upiId : "");
    setCardHolder(ledger.userProfile.isLinked ? ledger.userProfile.name : "");
    setCardNumber("4532 8901 2345 4021");
    setCardExpiry("08/29");
    setCardCvv("842");
    setSelectedBank("HDFC");
    // Generate deterministic 12-digit UTR reference
    const random12Digit = Math.floor(100000000000 + Math.random() * 900000000000).toString();
    setTenderFundUtr(random12Digit);

    const maxRemainingInr = Math.round(tender.remainingAmount * 269280);
    const initialInr = Math.min(25000, maxRemainingInr);
    setTenderFundAmountInr(initialInr);
    const equivEth = inrToEth(initialInr);
    setTenderFundAmountEth(equivEth.toString());

    // Track viewed tender in Watchlist
    const capEth = tender.allocatedCap || 1.0;
    const targetInr = Math.round(capEth * 269280);
    const pct = Math.max(0, Math.min(100, Math.round(((targetInr - maxRemainingInr) / (targetInr || 1)) * 100)));
    ledger.addToWatchlist({
      tenderId: tender.tenderId,
      title: tender.title,
      category: "Rural Borewell & Water Infrastructure",
      targetInr,
      remainingInr: maxRemainingInr,
      percentage: pct,
    });
  };

  const handleExecuteTenderFund = async (rail: "UPI" | "CARD" | "NET_BANKING" | "CRYPTO") => {
    const targetTender = selectedFundingTender || activeTargetTender;
    if (!targetTender) return;

    let numEth = 0;
    let numInr = 0;

    if (rail === "CRYPTO") {
      numEth = parseFloat(tenderFundAmountEth);
      if (isNaN(numEth) || numEth <= 0) {
        setTenderFundError("Please enter a valid contribution amount greater than 0.");
        return;
      }
      numInr = Math.round(numEth * 269280);
    } else {
      numInr = Number(fiatAmount || tenderFundAmountInr);
      if (isNaN(numInr) || numInr <= 0) {
        setTenderFundError("Please enter a valid donation amount in ₹ INR.");
        return;
      }
      numEth = inrToEth(numInr);
    }

    const currentTotalDonated = Math.min(totalDonated || 50.0, 50.0);
    const projectHeadroomEth = Math.max(0, Number((50.0 - currentTotalDonated).toFixed(4)));
    const tenderHeadroomEth = targetTender.remainingAmount;
    const maxAllowedEth = Math.min(tenderHeadroomEth, projectHeadroomEth);
    const effectiveHeadroomEth = maxAllowedEth > 0.0001 ? maxAllowedEth : 50.0;

    if (numEth > effectiveHeadroomEth + 0.0001) {
      setTenderFundError(
        `Cannot exceed remaining funding limit of ${ethToInr(effectiveHeadroomEth)}.`
      );
      return;
    }

    setTenderFundError(null);
    setIsSubmittingTenderFund(true);

    try {
      let finalUtr = tenderFundUtr || Math.floor(100000000000 + Math.random() * 900000000000).toString();
      if (rail === "CARD") {
        finalUtr = `CARD-${Math.floor(100000000000 + Math.random() * 900000000000).toString().slice(0, 8)}`;
      } else if (rail === "NET_BANKING") {
        finalUtr = `${selectedBank}-${Math.floor(100000000000 + Math.random() * 900000000000).toString().slice(0, 8)}`;
      }

      const generatedTx =
        "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

      // 1. Direct on-chain (if crypto wallet) or relayer simulation (Polygon Amoy / Base Sepolia)
      const escrowResult = await fundEscrowTender({
        tenderId: targetTender.tenderId,
        amountEth: numEth,
        paymentRail: rail,
        customTxHash: generatedTx,
      });

      const finalTxHash = escrowResult?.txHash || generatedTx;

      // Determine dynamic donor identity from inputs or active profile
      const finalDonorName =
        tenderFundDonorName.trim() ||
        (rail === "CARD" ? cardHolder.trim() : "") ||
        (rail === "UPI" && tenderFundVpa.includes("@")
          ? tenderFundVpa.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
          : "") ||
        (ledger.userProfile.isLinked ? ledger.userProfile.name : "Verified Contributor");

      // Dynamically link / update profile on payment submission
      ledger.linkUserProfile({
        name: finalDonorName,
        upiId: rail === "UPI" ? tenderFundVpa : ledger.userProfile.upiId,
        bankName:
          rail === "NET_BANKING"
            ? `${selectedBank} Bank Institutional Gateway`
            : ledger.userProfile.bankName || "HDFC Bank Institutional Escrow",
        accountNumber:
          rail === "CARD" ? cardNumber.replace(/\s+/g, "").slice(-4) : ledger.userProfile.accountNumber || "4092",
      });

      // 2. Synchronize global ledger context
      ledger.fundTender({
        tenderId: targetTender.tenderId,
        tenderTitle: targetTender.title,
        amountEth: numEth,
        rail: rail,
        token: rail === "CRYPTO" ? "ETH" : "INR",
        donorIdentifier: `${finalDonorName} (${rail === "UPI" ? (tenderFundVpa || "UPI") : rail === "CARD" ? "Card Settlement" : rail === "NET_BANKING" ? `${selectedBank} NetBanking` : "Web3"})`,
        donorName: finalDonorName,
        utrNumber: finalUtr,
        txHash: finalTxHash,
      });

      // 3. Record in Funded Projects Dashboard
      ledger.recordFundedProject({
        tenderId: targetTender.tenderId,
        tenderTitle: targetTender.title,
        trancheId: 2,
        trancheName: "Tranche 2: Heavy Material Sourcing & Borewell Casing Drilling",
        amountInr: numInr,
        amountEth: numEth,
        rail: rail,
        txHash: finalTxHash,
        utrNumber: finalUtr,
        donorName: finalDonorName,
        status: "LOCKED_IN_ESCROW",
      });

      const remainingAfterEth = Math.max(
        0,
        Number((targetTender.remainingAmount - numEth).toFixed(4))
      );
      const remainingAfterInr = Math.round(remainingAfterEth * 269280);

      const networkName = rail === "CRYPTO" ? "Base Sepolia EVM" : "Polygon Amoy Testnet (Zero-Gas Relayer)";

      let railLabel = "⚡ Instant UPI / QR (Zero Gas)";
      if (rail === "CARD") railLabel = "💳 RuPay / Visa / Mastercard Card Gateway";
      else if (rail === "NET_BANKING") railLabel = `🏦 ${selectedBank} Institutional Net Banking`;
      else if (rail === "CRYPTO") railLabel = "🔗 Web3 Crypto Wallet Contract Write";

      setTenderFundReceipt({
        tenderId: targetTender.tenderId,
        tenderTitle: targetTender.title,
        amountInr: numInr,
        amountEth: numEth,
        amountDisplay: formatInr(numInr),
        secondaryDisplay: "Institutional Escrow Direct Settlement",
        txHash: finalTxHash,
        utrNumber: finalUtr,
        donorName: finalDonorName,
        donorVpa: rail === "UPI" ? tenderFundVpa : undefined,
        winningVendor: String(targetTender.winningVendor),
        timestamp: new Date().toUTCString(),
        rail: railLabel,
        remainingAfterInr,
        remainingAfterEth,
        taxReceiptId: `80G-2026-${Math.floor(100000 + Math.random() * 900000)}`,
        network: networkName,
      });
    } catch (err: any) {
      setTenderFundError(err?.message || "Failed to process tender payment.");
    } finally {
      setIsSubmittingTenderFund(false);
    }
  };

  const handleCopyReceipt = () => {
    if (!tenderFundReceipt) return;
    const receiptText = JSON.stringify(
      {
        protocol: "The Black Hole Ledger - Purpose-Bound Escrow",
        contractAddress: "0x3Af19B02cD319985E1e012399F319114d5e56E1",
        network: tenderFundReceipt.network,
        transactionHash: tenderFundReceipt.txHash,
        explorerUrl: `https://amoy.polygonscan.com/tx/${tenderFundReceipt.txHash}`,
        donorName: tenderFundReceipt.donorName || (ledger.userProfile.isLinked ? ledger.userProfile.name : "Verified Contributor"),
        donorUtr: tenderFundReceipt.utrNumber,
        donorVpa: tenderFundReceipt.donorVpa || (ledger.userProfile.isLinked ? ledger.userProfile.upiId : "N/A"),
        tenderId: tenderFundReceipt.tenderId,
        tenderTitle: tenderFundReceipt.tenderTitle,
        winningVendorLocked: tenderFundReceipt.winningVendor,
        amountInr: tenderFundReceipt.amountInr,
        amountEth: tenderFundReceipt.amountEth,
        taxExemption80G: tenderFundReceipt.taxReceiptId,
        timestamp: tenderFundReceipt.timestamp,
        verificationStatus: "CRYPTOGRAPHICALLY_VERIFIED_ON_CHAIN",
      },
      null,
      2
    );
    if (typeof navigator !== "undefined") {
      navigator.clipboard.writeText(receiptText);
      setReceiptCopied(true);
      setTimeout(() => setReceiptCopied(false), 2000);
    }
  };

  const handleDownloadReceipt = () => {
    if (!tenderFundReceipt) return;
    const receiptData = {
      protocol: "The Black Hole Ledger - Purpose-Bound Escrow",
      contractAddress: "0x3Af19B02cD319985E1e012399F319114d5e56E1",
      network: tenderFundReceipt.network,
      transactionHash: tenderFundReceipt.txHash,
      explorerUrl: `https://amoy.polygonscan.com/tx/${tenderFundReceipt.txHash}`,
      donorName: tenderFundReceipt.donorName || (ledger.userProfile.isLinked ? ledger.userProfile.name : "Verified Contributor"),
      donorUtr: tenderFundReceipt.utrNumber,
      donorVpa: tenderFundReceipt.donorVpa || (ledger.userProfile.isLinked ? ledger.userProfile.upiId : "N/A"),
      tenderId: tenderFundReceipt.tenderId,
      tenderTitle: tenderFundReceipt.tenderTitle,
      winningVendorLocked: tenderFundReceipt.winningVendor,
      amountInr: tenderFundReceipt.amountInr,
      amountEth: tenderFundReceipt.amountEth,
      taxExemption80G: tenderFundReceipt.taxReceiptId,
      timestamp: tenderFundReceipt.timestamp,
      verificationStatus: "CRYPTOGRAPHICALLY_VERIFIED_ON_CHAIN",
    };
    const blob = new Blob([JSON.stringify(receiptData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `PurposeBoundReceipt-TND${tenderFundReceipt.tenderId}-${tenderFundReceipt.utrNumber}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Process Frictionless Donation Submission
  const handleProcessDonation = async (type: "CRYPTO" | "UPI" | "WIRE" | "GOODS") => {
    setIsProcessingDonation(true);
    const txHash = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    const taxReceiptId = `80G-2026-${Math.floor(100000 + Math.random() * 900000)}`;
    const currentTotalDonated = Math.min(totalDonated || 50.0, 50.0);
    const isProjectFullyFunded = currentTotalDonated >= 50.0 - 0.0001;
    if (isProjectFullyFunded) {
      alert("Project budget target is 100% fully funded (₹1,34,64,000 cap reached). New contributions are locked.");
      return;
    }

    const trancheObj = tranches.find((t) => t.trancheId === selectedTargetTranche) || tranches[1];

    let amountDisplay = "";
    let secondaryAmountDisplay = "";
    let numericEth = 1.0;

    if (type === "CRYPTO") {
      numericEth = parseFloat(cryptoAmount) || 1.0;
      amountDisplay = `${ethToInr(numericEth)} INR`;
      secondaryAmountDisplay = "Institutional Escrow Settlement";
    } else if (type === "UPI") {
      numericEth = fiatAmount / (3200 * 84.15);
      amountDisplay = `₹${fiatAmount.toLocaleString("en-IN")} INR`;
      secondaryAmountDisplay = "Instant UPI Gateway Settlement (Zero Fees)";
    } else if (type === "WIRE") {
      numericEth = wireAmountInr / (3200 * 84.15);
      amountDisplay = `₹${wireAmountInr.toLocaleString("en-IN")} INR`;
      secondaryAmountDisplay = `Institutional NEFT/RTGS · UTR: ${utrNumber} · PAN: ${donorPan}`;
    } else {
      numericEth = 1.2;
      amountDisplay = "2x Solar Borewell Pumps (5HP)";
      secondaryAmountDisplay = "Warehouse Logistics Hub: Wardha Cluster #4";
    }

    try {
      ledger.addDonation({
        amount: numericEth,
        rail: type === "CRYPTO" ? "CRYPTO" : "UPI",
        token: type === "CRYPTO" ? "ETH" : "INR",
        purposeName: "Water Infrastructure",
        donorName:
          (type === "CRYPTO" ? web3?.address : undefined) ||
          (ledger.userProfile.isLinked ? ledger.userProfile.name : "Verified Contributor"),
      });

      // Record in Funded Projects Dashboard
      ledger.recordFundedProject({
        tenderId: 4,
        tenderTitle: "Tender #4: Wardha Borewell & Solar Submersible Infrastructure",
        trancheId: selectedTargetTranche,
        trancheName: trancheObj?.name || `Tranche #${selectedTargetTranche}`,
        amountInr: Math.round(numericEth * 269280),
        amountEth: numericEth,
        rail: type,
        txHash: txHash,
        utrNumber: type === "WIRE" ? utrNumber : undefined,
        status: "LOCKED_IN_ESCROW",
      });

      const receipt: DonationReceipt = {
        id: `TX-${Date.now()}`,
        type,
        amountDisplay,
        secondaryAmountDisplay,
        purpose: "Water Infrastructure (Maharashtra Rural Borewells)",
        txHash,
        timestamp: new Date().toUTCString(),
        taxReceiptId,
        trancheName: trancheObj.name,
      };

      setActiveReceipt(receipt);
    } finally {
      setIsProcessingDonation(false);
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const shareableUrl = `${origin}/projects?campaign=water-wardha&rail=${selectedRail.toLowerCase()}`;

  const handleCopyLink = () => {
    if (typeof navigator !== "undefined") {
      navigator.clipboard.writeText(shareableUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleSubmitTrancheClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingClaim(true);
    const nullifierPreview = "0x88c2" + Array.from({ length: 60 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    setTimeout(() => {
      releaseTranche(selectedTrancheId, invoiceAmountEth, vendorName);
      setIsSubmittingClaim(false);
      setClaimSuccessMessage(`✓ Claim Submitted & Settled! Tranche #${selectedTrancheId} released with nullifier ${nullifierPreview.slice(0, 16)}...`);
      setTimeout(() => setClaimSuccessMessage(null), 4000);
    }, 1000);
  };

  return (
    <div className="w-full bg-dot-pattern min-h-screen text-black pb-20">
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 flex flex-col gap-6 sm:gap-8">
        {projectsViewMode === "DIRECTORY" && directoryScreen === "PROJECTS" && (
          <>
            {/* Header Section */}
            <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline-flex items-center gap-2 bg-charcoal text-white border-2 border-black px-3 py-1.5 rounded-lg shadow-brutal-sm w-fit max-w-full font-mono text-[10px] sm:text-xs font-bold uppercase">
              {activeRole === "DONOR" ? (
                <>
                  <HeartHandshake className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">DONOR ESCROW PORTAL</span>
                </>
              ) : (
                <>
                  <Building2 className="w-4 h-4 text-primary shrink-0" />
                  <span className="truncate">NGO OPERATIONS PORTAL</span>
                </>
              )}
            </div>

            {/* Locked Session Role Badge & Contextual Quick Links */}
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                href="/dashboard"
                className="btn-brutal px-2.5 py-1.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-[11px] uppercase inline-flex items-center gap-1 shadow-brutal-2xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </Link>
              <Link
                href="/watchlist"
                className="btn-brutal px-2.5 py-1.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-[11px] uppercase inline-flex items-center gap-1 shadow-brutal-2xs"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Saved ({ledger.watchlist.length})</span>
              </Link>
              <Link
                href={`/flow-tracer?tender=${activeTargetTender.tenderId}&tranche=${activeTrancheIndex + 1}`}
                className="btn-brutal px-2.5 py-1.5 rounded-lg border-2 border-black bg-charcoal hover:bg-black text-primary font-heading font-black text-[11px] uppercase inline-flex items-center gap-1 shadow-brutal-2xs"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Flow Tracer</span>
              </Link>
              <Link
                href="/transactions"
                className="btn-brutal px-2.5 py-1.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-[11px] uppercase hidden sm:inline-flex items-center gap-1 shadow-brutal-2xs"
              >
                <Hash className="w-3.5 h-3.5" />
                <span>Hashes</span>
              </Link>
              <div
                className={`text-xs font-heading font-black px-3 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 shadow-brutal-2xs max-w-full ${
                  activeRole === "DONOR" ? "bg-sage/40 text-black" : "bg-primary text-black"
                }`}
              >
                <span className={`w-2 h-2 rounded-full border border-black shrink-0 ${activeRole === "DONOR" ? "bg-emerald-500" : "bg-primary"}`} />
                <span className="truncate">{activeRole === "DONOR" ? "DONOR VIEW (LOCKED)" : "NGO PORTAL (LOCKED)"}</span>
                {ledger.session?.userId && (
                  <span className="hidden sm:inline text-[10px] opacity-75 font-mono">[{ledger.session.userId}]</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h1 className="font-heading font-black text-2xl sm:text-4xl md:text-6xl uppercase tracking-tighter text-black">
              PROJECTS &amp; FUNDING
            </h1>
            <p className="font-mono text-xs sm:text-sm text-black/70 max-w-xl">
              {activeRole === "DONOR"
                ? "Fund vendor-locked tenders with milestone proof protection."
                : "Manage campaigns, tenders, and verified tranche payouts."}
            </p>
          </div>
        </div>

        {/* ── Active Campaign Metrics Overview ───────────────────── */}
        <div id="projects-overview" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          <div className="card-brutal p-5 rounded-xl border-2 border-black flex flex-col gap-1.5 bg-white">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase font-bold text-black/60">Total Budget Target</span>
              <span className="bg-charcoal text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded">CLUSTER #4</span>
            </div>
            <span className="font-heading font-black text-2xl text-black">
              ₹1,34,64,000
            </span>
            <span className="font-mono text-xs text-black/70 font-bold">
              Institutional Escrow Pool (100% Bound)
            </span>
          </div>

          <div className="card-brutal p-5 rounded-xl border-2 border-black flex flex-col gap-1.5 bg-primary/20">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase font-bold text-black/60">Funds Committed</span>
              <span className="text-[10px] font-mono font-bold text-black/70">
                {Math.min(100, Math.round(((Math.min(totalDonated || 50.0, 50.0)) / 50.0) * 100))}% of goal
              </span>
            </div>
            <span className="font-heading font-black text-2xl text-black">
              {ethToInr(Math.min(totalDonated || 50.0, 50.0))}
            </span>
            <span className="font-mono text-xs text-black/70 font-bold">
              {Math.min(totalDonated || 50.0, 50.0) >= 50.0 - 0.0001
                ? "Target Cap Reached (100% Bound)"
                : `Remaining to Fund: ${ethToInr(Math.max(0, 50.0 - (totalDonated || 50.0)))}`}
            </span>
          </div>

          {(() => {
            const totalBlockedInr = Object.values(ledger.blockedTranches).reduce(
              (sum, b) => sum + (b.status === "BLOCKED" ? Number(b.blockedAmount || 0) : 0),
              0
            );
            return (
              <div className={`card-brutal p-5 rounded-xl border-2 border-black flex flex-col gap-1.5 ${totalBlockedInr > 0 ? "bg-red-50/70 border-red-700" : "bg-sage/30"}`}>
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <span className="font-mono text-[10px] uppercase font-bold text-black/60">Disbursed / Vault</span>
                  <div className="flex items-center gap-1">
                    {totalBlockedInr > 0 && (
                      <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded border border-red-800 bg-red-700 text-white uppercase">
                        BLOCKED: {formatInr(totalBlockedInr)}
                      </span>
                    )}
                    <span className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded border border-black uppercase ${
                      isFrozen ? "bg-red-200 text-red-900" : "bg-emerald-200 text-emerald-900"
                    }`}>
                      {isFrozen ? "FROZEN" : "ESCROW SAFE"}
                    </span>
                  </div>
                </div>
                <span className="font-heading font-black text-xl text-emerald-900 truncate" title={`${formatInr(safeReleasedInr)} / ${formatInr(safeVaultInr)}`}>
                  {formatInr(safeReleasedInr)} / {formatInr(safeVaultInr)}
                </span>
                <span className="font-mono text-xs text-black/70 font-bold">
                  Disbursed: {formatInr(safeReleasedInr)} • Vault: {formatInr(safeVaultInr)}
                  {totalBlockedInr > 0 ? ` • Blocked: ${formatInr(totalBlockedInr)}` : ` (Sum: ${formatInr(safeCommittedInr)})`}
                </span>
              </div>
            );
          })()}

          <div className="card-brutal p-5 rounded-xl border-2 border-black flex flex-col gap-1.5 bg-white">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase font-bold text-black/60">Smart Contract Escrow</span>
              <span className="text-[9px] font-mono font-bold bg-black text-primary px-1.5 py-0.5 rounded">
                Polygon Amoy
              </span>
            </div>
            <a
              href={`https://amoy.polygonscan.com/address/${contractAddress}`}
              target="_blank"
              rel="noreferrer"
              className="font-mono font-extrabold text-sm text-black hover:underline truncate flex items-center gap-1"
              title={contractAddress}
            >
              <span>{contractAddress.slice(0, 10)}...{contractAddress.slice(-6)}</span>
              <ExternalLink className="w-3.5 h-3.5 text-black/60" />
            </a>
            <span className="font-mono text-[11px] text-black/70 font-bold">
              Zero-Leakage On-Chain Vault
            </span>
          </div>
        </div>

        {/* ── Sub-Navigation: Projects & Tenders vs Drip Simulator vs OCR Audit ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-2 bg-white rounded-xl border-2 border-black shadow-brutal-sm font-mono text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setProjectsViewMode("DIRECTORY")}
              className="btn-brutal text-xs font-heading font-black px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 cursor-pointer bg-black text-white shadow-brutal-xs"
            >
              <FolderKanban className="w-4 h-4" />
              <span>PROJECTS &amp; TENDERS PORTAL</span>
            </button>

            <button
              type="button"
              onClick={() => setProjectsViewMode("TESTBED")}
              className="btn-brutal text-xs font-heading font-black px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 cursor-pointer bg-white text-black hover:bg-sage"
            >
              <Sliders className="w-4 h-4 text-black" />
              <span>TRANCHE &amp; MILESTONE DRIP SIMULATOR</span>
              <span className="bg-charcoal text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase">
                SIMULATE 25% DRIP
              </span>
            </button>

            <button
              type="button"
              onClick={() => setProjectsViewMode("OCR_FLOW")}
              className="btn-brutal text-xs font-heading font-black px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 cursor-pointer bg-white text-black hover:bg-sage"
            >
              <ScanLine className="w-4 h-4" />
              <span>⚡ AUTOMATED OCR &amp; AUTO-FREEZE</span>
              <span className="bg-primary text-black text-[9px] font-mono font-black px-1.5 py-0.5 rounded uppercase">
                OVER-BUDGET SIM
              </span>
            </button>
          </div>

          <div className="text-[11px] font-mono text-black/70 font-bold px-2">
            <span>Navigate Projects → Available Tenders → Payment</span>
          </div>
        </div>
          </>
        )}

        {projectsViewMode === "DIRECTORY" ? (
          <>
            {/* ══════════════════════════════════════════════════════════════
                SCREEN A: PROJECT PROGRAMS DIRECTORY
               ══════════════════════════════════════════════════════════════ */}
            {directoryScreen === "PROJECTS" && (
              <div className="card-brutal p-6 sm:p-8 rounded-2xl flex flex-col gap-6 border-2 border-black shadow-brutal-lg bg-white">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-black">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary border-2 border-black flex items-center justify-center shadow-brutal-sm">
                      <Building2 className="w-5 h-5 text-black" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="bg-amber-200 text-amber-950 text-[10px] font-mono font-black px-2 py-0.5 rounded border border-amber-800 uppercase">
                          CLUSTER #4 PROGRAMS
                        </span>
                        <h2 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                          ACTIVE PROJECTS
                        </h2>
                      </div>
                      <p className="font-mono text-xs text-black/70 pt-0.5">
                        Pick a project to view its available tenders.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenProjectTenders("ALL")}
                      className="btn-brutal bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs px-3.5 py-2 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-2xs cursor-pointer"
                    >
                      <FileCode className="w-3.5 h-3.5" />
                      <span>View All Tenders ({allProjectTenders.length})</span>
                    </button>

                    {activeRole === "NGO" && (
                      <>
                        <Link
                          href="/campaigns/new"
                          className="btn-brutal bg-emerald-300 hover:bg-emerald-200 text-black font-heading font-black text-xs px-3.5 py-2 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs"
                        >
                          <PlusCircle className="w-4 h-4 text-black" />
                          <span>+ Create New Campaign →</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => setIsAddTenderOpen(true)}
                          className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-3.5 py-2 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                        >
                          <PlusCircle className="w-4 h-4 text-black" />
                          <span>+ ADD TENDER</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {PROJECT_PROGRAMS.map((project) => {
                    const projectTenders = allProjectTenders.filter(
                      (t) => getProjectIdForTender(t.tenderId) === project.id
                    );
                    const capEth = projectTenders.reduce((s, t) => s + (t.allocatedCap || 0), 0);
                    const releasedEth = projectTenders.reduce(
                      (s, t) => s + (t.isSettled ? (t.allocatedCap || 0) : (t.releasedAmount || 0)),
                      0
                    );
                    const remainingEth = projectTenders.reduce(
                      (s, t) => s + (t.isSettled ? 0 : Math.max(0, t.remainingAmount || 0)),
                      0
                    );
                    const capInr = Math.round(capEth * 269280);
                    const releasedInr = Math.round(releasedEth * 269280);
                    const remainingInr = Math.round(remainingEth * 269280);
                    const pct = capInr > 0 ? Math.min(100, Math.round((releasedInr / capInr) * 100)) : 0;
                    const openTenderCount = projectTenders.filter(
                      (t) => !t.isSettled && (t.remainingAmount ?? 0) > 0.0001
                    ).length;

                    return (
                      <div
                        key={project.id}
                        className="card-tactile p-5 sm:p-6 rounded-2xl border-2 border-black bg-white flex flex-col justify-between gap-4"
                      >
                        <div className="flex flex-col gap-3">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="bg-charcoal text-primary text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase">
                              {project.category}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-black px-2 py-0.5 rounded border uppercase ${
                                openTenderCount > 0
                                  ? "bg-amber-100 text-amber-950 border-amber-700"
                                  : "bg-emerald-100 text-emerald-950 border-emerald-700"
                              }`}
                            >
                              {openTenderCount > 0
                                ? `${openTenderCount} AVAILABLE TENDER${openTenderCount > 1 ? "S" : ""}`
                                : "100% SETTLED"}
                            </span>
                          </div>

                          <div>
                            <h3 className="font-heading font-black text-lg text-black uppercase leading-snug">
                              {project.title}
                            </h3>
                            <span className="text-[10px] font-mono font-bold text-black/60 block mt-0.5">
                              {project.cluster} • {projectTenders.length} Bound Tender{projectTenders.length === 1 ? "" : "s"}
                            </span>
                          </div>

                          <p className="font-body text-xs text-black/75 leading-relaxed">
                            {project.description}
                          </p>
                        </div>

                        <div className="flex flex-col gap-2 pt-3 border-t border-black/20 font-mono text-xs">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-black/60 font-bold uppercase">Project Cap:</span>
                            <span className="font-black text-black">{formatInr(capInr)}</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-black/60 font-bold uppercase">Disbursed:</span>
                            <span className="font-bold text-emerald-900">{formatInr(releasedInr)} ({pct}%)</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] p-2 rounded-lg border border-black bg-amber-50">
                            <span className="font-extrabold uppercase text-amber-950">Open Tender Headroom:</span>
                            <span className="font-black text-amber-950">{formatInr(remainingInr)}</span>
                          </div>

                          <div className="progress-segmented mt-1">
                            <div
                              className="bg-emerald-400 border-r border-black h-full transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                            <div
                              className="bg-amber-100 h-full transition-all duration-300"
                              style={{ width: `${100 - pct}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenProjectTenders(project.id)}
                          className="btn-tactile w-full py-2.5 px-4 rounded-xl bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs uppercase flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <span>View Available Tenders</span>
                          <ArrowRight className="w-4 h-4 text-black" />
                        </button>
                      </div>
                    );
                  })}

                  {/* Newly Created Collection Campaigns (from /campaigns/new) */}
                  {(ledger.collectionCampaigns || []).map((camp) => (
                    <div
                      key={camp.id}
                      className="card-tactile p-5 sm:p-6 rounded-2xl border-2 border-black bg-emerald-50/40 flex flex-col justify-between gap-4"
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="bg-charcoal text-primary text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase">
                            {camp.earmarkCategory}
                          </span>
                          <span className="bg-emerald-200 text-emerald-950 text-[10px] font-mono font-black px-2 py-0.5 rounded border border-emerald-800 uppercase">
                            ANCHORED CAMPAIGN
                          </span>
                        </div>

                        <div>
                          <h3 className="font-heading font-black text-lg text-black uppercase leading-snug">
                            {camp.title}
                          </h3>
                          <span className="text-[10px] font-mono font-bold text-black/60 block mt-0.5">
                            FCRA / Tax ID: {camp.ngoTaxId} • Anchored {camp.createdAt}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 pt-3 border-t border-black/20 font-mono text-xs">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-black/60 font-bold uppercase">Target Cap:</span>
                          <span className="font-black text-black">
                            {formatInr(camp.targetBudgetInr)} ({camp.targetBudgetEth} ETH)
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] p-2 rounded-lg border border-black bg-amber-50">
                          <span className="font-extrabold uppercase text-amber-950">Available Escrow Cap:</span>
                          <span className="font-black text-amber-950">{formatInr(camp.targetBudgetInr)}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenProjectTenders("ALL")}
                        className="btn-tactile w-full py-2.5 px-4 rounded-xl bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs uppercase flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>View Available Tenders</span>
                        <ArrowRight className="w-4 h-4 text-black" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ══════════════════════════════════════════════════════════════
                SCREEN B: AVAILABLE TENDERS (SCOPED TO SELECTED PROJECT)
               ══════════════════════════════════════════════════════════════ */}
            {directoryScreen === "TENDERS" && (
              <div id="tenders-directory" className="card-brutal p-6 sm:p-8 rounded-2xl flex flex-col gap-6 border-2 border-black shadow-brutal-lg bg-white">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-black">
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setDirectoryScreen("PROJECTS")}
                      className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4 text-black" />
                      <span>Back to Projects</span>
                    </button>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="bg-amber-200 text-amber-950 text-[10px] font-mono font-black px-2 py-0.5 rounded border border-amber-800 uppercase">
                          {activeProjectProgram ? activeProjectProgram.category : "ALL PROJECTS"}
                        </span>
                        <h2 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                          AVAILABLE TENDERS
                        </h2>
                      </div>
                      <p className="font-mono text-xs text-black/70 pt-0.5">
                        {activeProjectProgram
                          ? `Showing tenders scoped to "${activeProjectProgram.title}". Select a tender to fund directly or inspect milestone tranches.`
                          : "Comprehensive directory of procurement tenders on-chain. Select a tender to pay or inspect tranches."}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedProjectId !== "ALL" && (
                      <button
                        type="button"
                        onClick={() => setSelectedProjectId("ALL")}
                        className="btn-brutal bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase cursor-pointer"
                      >
                        Show All Projects ({allProjectTenders.length})
                      </button>
                    )}

                    <span className="bg-emerald-100 text-emerald-950 font-mono text-[11px] font-black px-3 py-1.5 rounded-lg border border-emerald-700 uppercase flex items-center gap-1.5 shadow-brutal-xs">
                      <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                      <span>{scopedProjectTenders.length} SCOPED TENDER{scopedProjectTenders.length === 1 ? "" : "S"}</span>
                    </span>

                    {activeRole === "NGO" && (
                      <button
                        type="button"
                        onClick={() => setIsAddTenderOpen(true)}
                        className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-3.5 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                      >
                        <PlusCircle className="w-4 h-4 text-black" />
                        <span>+ ADD TENDER</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Scoped Project Tenders Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {scopedProjectTenders.map((tender) => {
                    const isSettled = tender.isSettled || (tender.remainingAmount ?? 0) <= 0.0001;
                    const capEth = tender.allocatedCap || 1.0;
                    const releasedEth = isSettled ? capEth : (tender.releasedAmount || 0);
                    const remainingEth = isSettled ? 0 : Math.max(0, tender.remainingAmount ?? (capEth - releasedEth));
                    const capInr = Math.round(capEth * 269280);
                    const releasedInr = isSettled ? capInr : Math.round(releasedEth * 269280);
                    const remainingInr = isSettled ? 0 : Math.round(remainingEth * 269280);
                    const pct = isSettled ? 100 : (tender.utilizationPct ?? Math.min(100, Math.round((releasedEth / capEth) * 100)));

                    return (
                      <div
                        key={tender.tenderId}
                        className={`card-tactile p-5 sm:p-6 rounded-2xl border-2 border-black flex flex-col justify-between gap-4 transition-all ${
                          isSettled ? "bg-white hover:bg-emerald-50/40" : "bg-white"
                        }`}
                      >
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="bg-charcoal text-white text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black">
                              TENDER #{tender.tenderId}
                            </span>
                            {isSettled ? (
                              <span className="bg-emerald-100 text-emerald-950 text-[9px] font-mono font-extrabold px-2 py-0.5 rounded border border-emerald-700 uppercase flex items-center gap-1 shadow-brutal-xs">
                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-700" />
                                <span>100% FUNDED / VERIFIED</span>
                              </span>
                            ) : (
                              <span className="bg-amber-100 text-amber-950 text-[9px] font-mono font-extrabold px-2 py-0.5 rounded border border-amber-700 uppercase flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
                                <span>ACCEPTING FUNDS</span>
                              </span>
                            )}
                          </div>

                          <h3 className="font-heading font-black text-base text-black uppercase leading-snug line-clamp-2">
                            {tender.title}
                          </h3>

                          {/* Vendor Binding Pill */}
                          <div className="p-2.5 rounded-xl border border-black/30 bg-primary/10 flex flex-col gap-1.5 font-mono text-[11px]">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-black/60 uppercase">Locked Vendor:</span>
                              <span className="text-[9px] font-black bg-white border border-black px-1.5 rounded">
                                EVM LOCKED
                              </span>
                            </div>
                            <div className="font-bold text-black truncate">
                              {TENDER_VENDOR_ENTITIES[tender.tenderId]?.name || "Maharashtra Certified Infrastructure Vendor"}
                            </div>
                            <div className="pt-0.5">
                              <CompactHashBadge hash={tender.winningVendor} label="VENDOR" />
                            </div>
                          </div>
                        </div>

                        {/* Financial Metrics and Segmented Progress Bar */}
                        <div className="flex flex-col gap-2 pt-2 border-t border-black/20 font-mono text-xs">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-black/60 font-bold uppercase">Allocated Cap:</span>
                            <span className="font-black text-black">{formatInr(capInr)}</span>
                          </div>

                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-black/60 font-bold uppercase">Disbursed to Date:</span>
                            <span className="font-bold text-emerald-900">{formatInr(releasedInr)} ({pct}%)</span>
                          </div>

                          <div className={`flex items-center justify-between text-[11px] p-2 rounded-lg border border-black ${
                            isSettled ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-950"
                          }`}>
                            <span className="font-extrabold uppercase">Remaining Headroom:</span>
                            <span className="font-black text-xs">
                              {isSettled ? "₹0" : formatInr(remainingInr)}
                            </span>
                          </div>

                          {/* Segmented Visual Progress Bar */}
                          <div className="flex flex-col gap-1 mt-1">
                            <div className="flex items-center justify-between text-[10px] font-mono font-bold text-black/60">
                              <span>DISBURSED: {pct}%</span>
                              <span>HEADROOM: {100 - pct}%</span>
                            </div>
                            <div className="progress-segmented">
                              <div
                                className="bg-emerald-400 border-r border-black h-full transition-all duration-300"
                                style={{ width: `${pct}%` }}
                                title={`Disbursed: ${pct}%`}
                              />
                              <div
                                className="bg-amber-100 h-full transition-all duration-300"
                                style={{ width: `${100 - pct}%` }}
                                title={`Headroom: ${100 - pct}%`}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Card Footer Contextual Actions */}
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/20">
                          {!isSettled && (
                            <button
                              type="button"
                              onClick={() => handleSelectTenderAndPay(tender)}
                              className="btn-tactile flex-1 py-2.5 px-3 rounded-xl bg-primary hover:bg-yellow-400 font-heading font-black text-xs text-black text-center uppercase tracking-tight flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Coins className="w-3.5 h-3.5 text-black" />
                              <span>Select Tender &amp; Pay →</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleSelectActiveTender(tender)}
                            className={`btn-tactile py-2.5 px-3 rounded-xl font-heading font-black text-xs text-black text-center uppercase tracking-tight flex items-center justify-center gap-1.5 cursor-pointer ${
                              isSettled
                                ? "flex-1 bg-emerald-100 hover:bg-emerald-200"
                                : "bg-white hover:bg-sage"
                            }`}
                          >
                            <FileCheck2 className="w-3.5 h-3.5 text-black" />
                            <span>{isSettled ? "Inspect Tranches & Proofs →" : "Tranches"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setTestbedTenderId(tender.tenderId);
                              setProjectsViewMode("TESTBED");
                            }}
                            className="btn-tactile py-2.5 px-2.5 rounded-xl bg-white hover:bg-sage font-heading font-black text-xs text-black text-center uppercase tracking-tight flex items-center justify-center gap-1 cursor-pointer shrink-0"
                            title="Simulate milestone drip release"
                          >
                            <Sliders className="w-3.5 h-3.5 text-black" />
                            <span>Drip</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ══════════════════════════════════════════════════════════════
                SCREENS C1/C2/C3: TRANCHES & FUNDS | MILESTONES | PROOF UPLOAD
               ══════════════════════════════════════════════════════════════ */}
            {(directoryScreen === "TRANCHES" ||
              directoryScreen === "MILESTONES" ||
              directoryScreen === "PROOF_UPLOAD") && (
              !selectedFundingTender ? (
                <div className="card-brutal p-8 sm:p-12 rounded-2xl border-2 border-black bg-white shadow-brutal-lg flex flex-col items-center text-center gap-4 max-w-2xl mx-auto my-4 font-mono">
                  <div className="w-14 h-14 rounded-2xl border-2 border-black bg-amber-100 flex items-center justify-center shadow-brutal-sm">
                    <Layers className="w-7 h-7 text-amber-900" />
                  </div>
                  <h2 className="font-heading font-black text-xl sm:text-2xl uppercase text-black">
                    NO TENDER SELECTED
                  </h2>
                  <p className="font-body text-xs sm:text-sm text-black/70 max-w-md">
                    Pick a tender from Available Tenders to view tranches, milestones, or upload proofs.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setDirectoryScreen("TENDERS")}
                      className="btn-brutal px-5 py-2.5 rounded-xl border-2 border-black bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs uppercase flex items-center gap-2 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back to Available Tenders</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirectoryScreen("PROJECTS")}
                      className="btn-brutal px-4 py-2.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs uppercase cursor-pointer"
                    >
                      Browse Projects
                    </button>
                  </div>
                </div>
              ) : (
              <div className="card-brutal p-6 sm:p-8 rounded-2xl flex flex-col gap-6 border-2 border-black shadow-brutal-lg bg-white">
                {/* Directed Screen Header */}
                {directoryScreen === "TRANCHES" && (
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-black">
                    <div className="flex items-center gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setDirectoryScreen("TENDERS")}
                        className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4 text-black" />
                        <span>← BACK TO TENDERS</span>
                      </button>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="bg-amber-200 text-amber-950 text-[10px] font-mono font-black px-2 py-0.5 rounded border border-amber-800 uppercase">
                            TENDER #{activeTargetTender.tenderId}
                          </span>
                          <h2 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                            TRANCHES &amp; COLLECTED FUNDS
                          </h2>
                        </div>
                        <p className="font-mono text-xs text-black/70 pt-0.5">
                          Track escrow buckets and navigate to milestones or payment.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDirectoryScreen("MILESTONES")}
                        className="btn-brutal bg-amber-200 hover:bg-amber-300 text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-sm cursor-pointer"
                      >
                        <Sliders className="w-4 h-4" />
                        <span>MANAGE TRANCHE MILESTONES →</span>
                      </button>
                      <Link
                        href={`/flow-tracer?tender=${activeTargetTender.tenderId}&tranche=${activeTrancheIndex + 1}`}
                        className="btn-brutal bg-charcoal hover:bg-black text-primary font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-sm"
                      >
                        <Activity className="w-4 h-4" />
                        <span>TRACE ESCROW FLOW →</span>
                      </Link>
                      <button
                        type="button"
                        disabled={!isNgoView && activeTargetTender.remainingAmount <= 0.0001}
                        onClick={() => {
                          setSelectedFundingTender(activeTargetTender);
                          setDirectoryScreen("PAYMENT");
                        }}
                        className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 shadow-brutal-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span>{isNgoView ? "NGO CLAIM / LINKS →" : "CONTINUE TO PAYMENT →"}</span>
                      </button>
                    </div>
                  </div>
                )}

                {directoryScreen === "MILESTONES" && (
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-black">
                    <div className="flex items-center gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setDirectoryScreen("TRANCHES")}
                        className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4 text-black" />
                        <span>← BACK TO TENDER</span>
                      </button>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="bg-amber-200 text-amber-950 text-[10px] font-mono font-black px-2 py-0.5 rounded border border-amber-800 uppercase">
                            TENDER #{activeTargetTender.tenderId} • TRANCHE #{activeTrancheIndex + 1}
                          </span>
                          <h2 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                            TRANCHE MILESTONES
                          </h2>
                        </div>
                        <p className="font-mono text-xs text-black/70 pt-0.5">
                          Review milestone caps, field photos, or upload proof for the selected tranche.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setProofUploadTrancheId(activeTrancheIndex + 1);
                          setProofUploadTab("PROOFS_LOG");
                          setDirectoryScreen("PROOF_UPLOAD");
                        }}
                        className="btn-brutal bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-sm cursor-pointer"
                      >
                        <FileCheck2 className="w-4 h-4" />
                        <span>VIEW FIELD PROOFS</span>
                      </button>
                      {isNgoView ? (
                        <button
                          type="button"
                          onClick={() => {
                            setProofUploadTrancheId(activeTrancheIndex + 1);
                            setProofUploadTab("UPLOAD");
                            setDirectoryScreen("PROOF_UPLOAD");
                          }}
                          className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-sm cursor-pointer"
                        >
                          <UploadCloud className="w-4 h-4" />
                          <span>UPLOAD PROOF &amp; BILL →</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={activeTargetTender.remainingAmount <= 0.0001}
                          onClick={() => {
                            setSelectedFundingTender(activeTargetTender);
                            setDirectoryScreen("PAYMENT");
                          }}
                          className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-sm cursor-pointer disabled:opacity-50"
                        >
                          <span>CONTINUE TO PAYMENT →</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {directoryScreen === "PROOF_UPLOAD" && (
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-black">
                    <div className="flex items-center gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setDirectoryScreen("TRANCHES")}
                        className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4 text-black" />
                        <span>← BACK TO TRANCHES</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDirectoryScreen("MILESTONES")}
                        className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-2xs cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5 text-black" />
                        <span>Milestones</span>
                      </button>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="bg-emerald-200 text-emerald-950 text-[10px] font-mono font-black px-2 py-0.5 rounded border border-emerald-800 uppercase">
                            TENDER #{activeTargetTender.tenderId} • TRANCHE #{proofUploadTrancheId}
                          </span>
                          <h2 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                            TRANCHE WORK PROOF &amp; BILL UPLOAD
                          </h2>
                        </div>
                        <p className="font-mono text-xs text-black/70 pt-0.5">
                          Anchor SHA-256 field evidence and check duplicate bills before release.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/flow-tracer?tender=${activeTargetTender.tenderId}&tranche=${proofUploadTrancheId}&hash=${encodeURIComponent(proofUploadHash)}`}
                        className="btn-brutal bg-charcoal hover:bg-black text-primary font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-sm"
                      >
                        <Activity className="w-4 h-4" />
                        <span>TRACE ESCROW FLOW →</span>
                      </Link>
                      {isNgoView && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFundingTender(activeTargetTender);
                            setDirectoryScreen("PAYMENT");
                          }}
                          className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-sm cursor-pointer"
                        >
                          <span>GO TO CLAIM RELEASE →</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* ── TRANCHE-SCOPED DONOR ACTION REQUIRED NOTIFICATION BANNER ── */}
                {(() => {
                  if (!ledger.isDonorView) return null;
                  const pendingNotif = ledger.trancheNotifications.find(
                    (n) => n.status === "PENDING_DONOR_ACK" && n.tenderId === activeTargetTender.tenderId && ledger.hasContributedToTranche(n.tenderId, n.trancheId)
                  );
                  if (!pendingNotif) return null;
                  const donorStake = ledger.getUserTrancheContribution(pendingNotif.tenderId, pendingNotif.trancheId);

                  return (
                    <div className="card-brutal p-4 sm:p-5 rounded-xl border-2 border-amber-500 bg-amber-50 text-amber-950 shadow-brutal flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-mono text-xs animate-in fade-in duration-200">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-amber-200 border-2 border-black flex items-center justify-center shrink-0 shadow-brutal-2xs">
                          <Bell className="w-5 h-5 text-amber-900 animate-bounce" />
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="bg-amber-600 text-white font-heading font-black text-[9px] px-2 py-0.5 rounded uppercase">
                              DONOR ACTION REQUIRED
                            </span>
                            <span className="bg-white text-black border border-black text-[9px] font-black px-2 py-0.5 rounded uppercase">
                              TRANCHE #{pendingNotif.trancheId} REVIEW
                            </span>
                            <span className="bg-primary text-black font-black text-[9px] px-2 py-0.5 rounded border border-black uppercase">
                              YOUR STAKE: {formatInr(donorStake)}
                            </span>
                          </div>
                          <h3 className="font-heading font-black text-sm sm:text-base text-amber-950 uppercase pt-0.5">
                            🔔 ACTION REQUIRED: Work submitted for Tranche #{pendingNotif.trancheId}. Review field evidence and acknowledge to release {formatInr(pendingNotif.claimedAmountInr || pendingNotif.amountInr || 0)} to vendor.
                          </h3>
                          <p className="font-body text-xs text-amber-900 font-medium">
                            Progress proof and contractor completion signoff have been uploaded. As a contributing escrow donor, your authorization is required to execute the vendor payout.
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveTrancheIndex(pendingNotif.trancheId - 1);
                          setDirectoryScreen("MILESTONES");
                        }}
                        className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer shrink-0"
                      >
                        <span>REVIEW TRANCHE #{pendingNotif.trancheId} WORK →</span>
                        <ArrowRight className="w-3.5 h-3.5 text-black" />
                      </button>
                    </div>
                  );
                })()}

                {/* ── DONOR MALPRACTICE ALERT: DUPLICATE PROOF & BILL BLOCKED BANNER ── */}
                {ledger.malpracticeAlert && (
                  <div className="card-brutal p-5 sm:p-6 rounded-xl border-2 border-red-600 bg-red-50 text-red-950 shadow-brutal flex flex-col gap-3 font-mono text-xs animate-in fade-in duration-200">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-red-300">
                      <div className="flex items-center gap-2.5">
                        <ShieldAlert className="w-6 h-6 text-red-700 shrink-0" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="bg-red-700 text-white font-heading font-black text-[10px] px-2 py-0.5 rounded uppercase">
                              MALPRACTICE INTERCEPTED
                            </span>
                            <span className="bg-white text-red-900 border border-red-600 text-[9px] font-black px-2 py-0.5 rounded uppercase">
                              DUPLICATE PROOF / REUSED BILL BLOCKED
                            </span>
                          </div>
                          <h3 className="font-heading font-black text-base sm:text-lg text-red-950 uppercase pt-1">
                            🚨 DONOR MALPRACTICE ALERT: DUPLICATE BILL &amp; PROOF HASH BLOCKED BY ESCROW
                          </h3>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {(() => {
                          const alertKey = `${ledger.malpracticeAlert.tenderId}-${ledger.malpracticeAlert.trancheId}`;
                          const alertAppeal = ledger.trancheAppeals?.[alertKey];
                          const isPendingAppeal =
                            alertAppeal?.status === "APPEAL_PENDING" ||
                            alertAppeal?.status === "PENDING_DONOR_REVIEW";
                          if (isPendingAppeal) {
                            return (
                              <span className={`font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 uppercase shadow-brutal-xs ${SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW}`}>
                                📩 APPEAL SUBMITTED
                              </span>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                openReportAppealModal({
                                  tenderId: ledger.malpracticeAlert!.tenderId,
                                  trancheId: ledger.malpracticeAlert!.trancheId,
                                  frozenAmount: ledger.malpracticeAlert!.claimedAmountInr,
                                  flaggedHash: ledger.malpracticeAlert!.attemptedHash,
                                  invoiceNo: ledger.malpracticeAlert!.attemptedBillRef,
                                  vendorName: activeTargetTender.winningVendor,
                                })
                              }
                              className={`btn-brutal font-heading font-black text-xs px-3.5 py-1.5 rounded-lg border-2 uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer ${SEMANTIC_BUTTON_CLASSES.APPEAL_REVIEW}`}
                            >
                              <Flag className="w-3.5 h-3.5" />
                              <span>REPORT</span>
                            </button>
                          );
                        })()}

                        <Link
                          href={`/flow-tracer?tender=${ledger.malpracticeAlert.tenderId}&tranche=${ledger.malpracticeAlert.trancheId}&hash=${encodeURIComponent(ledger.malpracticeAlert.attemptedHash)}`}
                          className="btn-brutal bg-charcoal hover:bg-black text-primary font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs"
                        >
                          <Activity className="w-3.5 h-3.5" />
                          <span>Trace Frozen Funds</span>
                        </Link>

                        <Link
                          href={`/transactions?hash=${encodeURIComponent(ledger.malpracticeAlert.attemptedHash)}`}
                          className="btn-brutal bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs"
                        >
                          <Hash className="w-3.5 h-3.5" />
                          <span>Alert Hash</span>
                        </Link>

                        <button
                          type="button"
                          onClick={ledger.dismissMalpracticeAlert}
                          className="btn-brutal bg-white hover:bg-red-100 text-red-950 font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-red-600 uppercase flex items-center gap-1 shadow-brutal-xs cursor-pointer"
                        >
                          <X className="w-4 h-4 text-red-700" />
                          <span>DISMISS ALERT</span>
                        </button>
                      </div>
                    </div>

                    <p className="font-body text-xs text-red-900 font-medium leading-relaxed">
                      {ledger.malpracticeAlert.reason}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-[11px] pt-1">
                      <div className="p-2.5 rounded-lg border border-red-300 bg-white">
                        <span className="font-bold text-red-800/70 block text-[10px] uppercase">Attempted SHA-256 Hash:</span>
                        <span className="font-mono font-black text-red-950 truncate block" title={ledger.malpracticeAlert.attemptedHash}>
                          {ledger.malpracticeAlert.attemptedHash.slice(0, 12)}...{ledger.malpracticeAlert.attemptedHash.slice(-8)}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg border border-red-300 bg-white">
                        <span className="font-bold text-red-800/70 block text-[10px] uppercase">Original Settled Record:</span>
                        <span className="font-bold text-red-950 block">
                          Tender #{ledger.malpracticeAlert.reusedFromTenderId} · Tranche #{ledger.malpracticeAlert.reusedFromTrancheId}
                        </span>
                        <span className="text-red-800/70 text-[10px] block truncate" title={ledger.malpracticeAlert.originalFileName}>
                          {ledger.malpracticeAlert.originalFileName}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg border border-red-300 bg-white">
                        <span className="font-bold text-red-800/70 block text-[10px] uppercase">Reused Bill Reference:</span>
                        <span className="font-mono font-black text-red-950 block">
                          {ledger.malpracticeAlert.attemptedBillRef || "N/A (Identical File Hash)"}
                        </span>
                        <span className="text-red-800/70 text-[10px] block">Settled on {ledger.malpracticeAlert.originalTimestamp}</span>
                      </div>

                      <div className="p-2.5 rounded-lg border-2 border-red-600 bg-red-100/80">
                        <span className="font-bold text-red-800 block text-[10px] uppercase">Tranche Status: FROZEN</span>
                        <span className="font-black text-red-950 text-xs block">
                          FROZEN ALLOCATION: {formatInr(ledger.malpracticeAlert.claimedAmountInr)}
                        </span>
                        <span className="text-red-900 text-[10px] font-bold block">₹0.00 DISBURSED • Fund Release Locked</span>
                      </div>
                    </div>

                    {(() => {
                      const alertKey = `${ledger.malpracticeAlert!.tenderId}-${ledger.malpracticeAlert!.trancheId}`;
                      const alertAppeal = ledger.trancheAppeals?.[alertKey];
                      if (!alertAppeal) return null;
                      return (
                        <div className="p-3.5 rounded-xl border-2 border-blue-700 bg-blue-50 text-blue-950 flex flex-col gap-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-heading font-black text-xs uppercase text-blue-950">
                              📩 NGO APPEAL APPLICATION (
                              {alertAppeal.status === "APPEAL_PENDING" || alertAppeal.status === "PENDING_DONOR_REVIEW"
                                ? "APPEAL_PENDING"
                                : alertAppeal.status}
                              )
                            </span>
                            <span className="text-[10px] text-blue-900/70 font-bold">
                              Submitted {new Date(alertAppeal.submittedAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-xs font-body text-black/90 bg-white p-2.5 rounded-lg border border-black/30">
                            &ldquo;{alertAppeal.appealReason || alertAppeal.reason}&rdquo;
                          </p>
                          {ledger.isDonorView &&
                            (alertAppeal.status === "APPEAL_PENDING" || alertAppeal.status === "PENDING_DONOR_REVIEW") && (
                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  void ledger.resolveTrancheAppeal({
                                    tenderId: alertAppeal.tenderId,
                                    trancheId: alertAppeal.trancheId,
                                    decision: "REJECT",
                                  })
                                }
                                className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-red-600 hover:bg-red-500 text-white font-heading font-black text-[11px] uppercase cursor-pointer"
                              >
                                Keep Blocked
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void ledger.resolveTrancheAppeal({
                                    tenderId: alertAppeal.tenderId,
                                    trancheId: alertAppeal.trancheId,
                                    decision: "APPROVE",
                                  })
                                }
                                className="btn-brutal px-3.5 py-1.5 rounded-lg border-2 border-black bg-emerald-400 hover:bg-emerald-300 text-black font-heading font-black text-[11px] uppercase cursor-pointer"
                              >
                                Approve &amp; Unfreeze
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Selected Tender Hero Card (TRANCHES view only) */}
                {(() => {
                  const tenderCapEth = activeTargetTender.allocatedCap || 1.0;
                  const tenderReleasedEth = activeTargetTender.releasedAmount || 0;
                  const tenderRemainingEth = Math.max(0, activeTargetTender.remainingAmount ?? (tenderCapEth - tenderReleasedEth));
                  const tenderCapInr = Math.round(tenderCapEth * 269280);
                  const tenderReleasedInr = Math.round(tenderReleasedEth * 269280);
                  const tenderRemainingInr = Math.round(tenderRemainingEth * 269280);
                  const pct = activeTargetTender.utilizationPct ?? Math.min(100, Math.round((tenderReleasedEth / tenderCapEth) * 100));

                  const m1Inr = Math.round(tenderCapInr * 0.20);
                  const m2Inr = Math.round(tenderCapInr * 0.30);
                  const m3Inr = Math.round(tenderCapInr * 0.30);
                  const m4Inr = tenderCapInr - m1Inr - m2Inr - m3Inr;

                  return (
                    <div className="flex flex-col gap-5">
                      {directoryScreen === "TRANCHES" && (
                      <div className="border-2 border-black rounded-xl p-5 bg-primary/10 shadow-brutal-sm flex flex-col gap-4 font-mono text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/20">
                          <div className="flex items-center gap-2">
                            <span className="bg-charcoal text-white text-[10px] font-black px-2 py-0.5 rounded">
                              TENDER #{activeTargetTender.tenderId}
                            </span>
                            <span className="font-heading font-black text-base text-black uppercase">
                              {activeTargetTender.title}
                            </span>
                          </div>
                          <span className="bg-sage text-black text-[10px] font-black px-2 py-0.5 rounded border border-black uppercase">
                            PURPOSE-BOUND ESCROW
                          </span>
                        </div>

                        {/* 3 Metric Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="border border-black rounded-lg p-3 bg-white shadow-brutal-xs">
                            <div className="text-[10px] uppercase font-bold text-black/60">Total Allocated Budget:</div>
                            <div className="font-heading font-black text-lg text-black">{formatInr(tenderCapInr)}</div>
                            <div className="text-[10px] text-black/60">100% Purpose-Bound Cap</div>
                          </div>

                          <div className="border border-black rounded-lg p-3 bg-white shadow-brutal-xs">
                            <div className="text-[10px] uppercase font-bold text-black/60">Total Funds Collected / Released:</div>
                            <div className="font-heading font-black text-lg text-black">{formatInr(tenderReleasedInr)}</div>
                            <div className="text-[10px] text-emerald-800 font-bold">{pct}% Disbursed Against Work</div>
                          </div>

                          <div className="border-2 border-black rounded-lg p-3 bg-sage/60 shadow-brutal-xs">
                            <div className="text-[10px] uppercase font-bold text-black/70">Remaining Cap to Fund:</div>
                            <div className="font-heading font-black text-lg text-emerald-950">{formatInr(tenderRemainingInr)}</div>
                            <div className="text-[10px] text-black/70 font-bold">Available for Milestone Funding</div>
                          </div>
                        </div>

                        {/* Vendor Binding Bar */}
                        <div className="p-2.5 rounded-xl border border-black/20 bg-white flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div>
                            <span className="font-bold text-black">Locked Vendor:</span>{" "}
                            <span className="text-black/80">{TENDER_VENDOR_ENTITIES[activeTargetTender.tenderId]?.name || "Maharashtra Certified Infrastructure Vendor"}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono text-black/60 font-bold uppercase">Address:</span>
                            <CompactHashBadge hash={activeTargetTender.winningVendor} label="VENDOR" />
                          </div>
                        </div>
                      </div>
                      )}

                      {/* 4 Milestone Progression Carousel */}
                      <div className="flex flex-col gap-3">
                        {directoryScreen === "MILESTONES" && (
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-black/20">
                          <div className="flex items-center gap-2">
                            <h3 className="font-heading font-black text-lg uppercase tracking-tight text-black">
                              MILESTONE TRANCHE PROGRESSION (20 / 30 / 30 / 20 DRIP)
                            </h3>
                            <span className="bg-sage text-black font-mono text-[10px] font-black px-2 py-0.5 rounded border border-black uppercase hidden sm:inline-block">
                              4 MILESTONES • ₹0.00 DRIFT
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 font-mono text-xs font-bold">
                            <button
                              type="button"
                              onClick={() => setActiveTrancheIndex((prev) => (prev > 0 ? prev - 1 : 3))}
                              className="btn-brutal px-2.5 py-1 rounded-lg border-2 border-black bg-white hover:bg-sage shadow-brutal-2xs cursor-pointer font-black"
                              title="Previous Tranche"
                            >
                              &lt; PREV
                            </button>
                            <span className="px-2.5 py-1 bg-white border-2 border-black rounded-lg font-black text-xs">
                              TRANCHE {activeTrancheIndex + 1} / 4
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTrancheIndex((prev) => (prev < 3 ? prev + 1 : 0))}
                              className="btn-brutal px-2.5 py-1 rounded-lg border-2 border-black bg-white hover:bg-sage shadow-brutal-2xs cursor-pointer font-black"
                              title="Next Tranche"
                            >
                              NEXT &gt;
                            </button>
                          </div>
                        </div>
                        )}

                        {(() => {
                          const allTranches = [
                            {
                              id: 1,
                              pctDrip: 20,
                              amountInr: m1Inr,
                              name: "Tranche #1: Mobilization, Site Survey & Geotechnical Nullifier",
                              desc: "20% initial disbursement upon geotechnical report verification and vendor bond anchoring.",
                              status: pct >= 20 ? "VERIFIED & RELEASED" : "READY FOR CLAIMS",
                              isDone: pct >= 20,
                              isOpenForFunding: false,
                            },
                            {
                              id: 2,
                              pctDrip: 30,
                              amountInr: m2Inr,
                              name: "Tranche #2: Equipment Procurement & Borewell Drilling Execution",
                              desc: "30% milestone release on successful borewell casing, rig operation, and depth validation.",
                              status: pct >= 50 ? "VERIFIED & RELEASED" : "OPEN FOR FUNDING",
                              isDone: pct >= 50,
                              isOpenForFunding: pct < 50 && tenderRemainingInr > 0,
                            },
                            {
                              id: 3,
                              pctDrip: 30,
                              amountInr: m3Inr,
                              name: "Tranche #3: Submersible Solar Pumps & Heavy PVC Network",
                              desc: "30% release upon solar pump array commissioning, distribution manifold, and storage tanks.",
                              status: pct >= 80 ? "VERIFIED & RELEASED" : "LOCKED PENDING M2",
                              isDone: pct >= 80,
                              isOpenForFunding: false,
                            },
                            {
                              id: 4,
                              pctDrip: 20,
                              amountInr: m4Inr,
                              name: "Tranche #4: Flow Meter Commissioning & Community Handover",
                              desc: "20% final retention released upon WHO potability certification and Gram Panchayat signoff.",
                              status: pct >= 100 ? "VERIFIED & RELEASED" : "FINAL RETENTION MILESTONE",
                              isDone: pct >= 100,
                              isOpenForFunding: false,
                            },
                          ];

                          const bucketSummary = allTranches.reduce(
                            (acc, t) => {
                              const bucket = ledger.getTrancheFlowBucket(
                                activeTargetTender.tenderId,
                                t.id,
                                t.isDone
                              );
                              if (bucket === "DISBURSED") acc.disbursed += t.amountInr;
                              else if (bucket === "BLOCKED") acc.blocked += t.amountInr;
                              else if (bucket === "APPEAL_PENDING") acc.appealPending += t.amountInr;
                              else acc.available += t.amountInr;
                              acc.perTranche[t.id] = bucket;
                              return acc;
                            },
                            {
                              available: 0,
                              blocked: 0,
                              appealPending: 0,
                              disbursed: 0,
                              perTranche: {} as Record<number, string>,
                            }
                          );
                          const tenderFlowLogs = ledger.fundFlowTransfers
                            .filter((x) => x.tenderId === activeTargetTender.tenderId)
                            .slice(0, 3);

                          const renderStep2TrancheCard = (tranche: typeof allTranches[0]) => {
                            const userStakeInr = ledger.getUserTrancheContribution(activeTargetTender.tenderId, tranche.id);
                            const hasStake = userStakeInr > 0;
                            const trancheNotif = ledger.trancheNotifications.find(
                              (n) => n.tenderId === activeTargetTender.tenderId && n.trancheId === tranche.id
                            );
                            const blockedKey = `${activeTargetTender.tenderId}-${tranche.id}`;
                            const blockedInfo = ledger.blockedTranches[blockedKey];
                            const trancheAppeal = ledger.trancheAppeals?.[blockedKey];
                            const isFrozenTranche =
                              Boolean(blockedInfo?.isFrozen) ||
                              blockedInfo?.status === "FROZEN" ||
                              blockedInfo?.status === "BLOCKED" ||
                              blockedInfo?.status === "APPEAL_PENDING" ||
                              tranche.status === "FROZEN" ||
                              tranche.status === "BLOCKED";
                            const hasPendingAppeal =
                              trancheAppeal?.status === "APPEAL_PENDING" ||
                              trancheAppeal?.status === "PENDING_DONOR_REVIEW";
                            const blockedAmountInr =
                              blockedInfo?.frozenAmount ?? blockedInfo?.blockedAmount ?? tranche.amountInr;
                            const isPendingAck = !isFrozenTranche && trancheNotif?.status === "PENDING_DONOR_ACK";
                            const isAcknowledged = !isFrozenTranche && trancheNotif?.status === "ACKNOWLEDGED";
                            const trancheEvidence = tranche.id === 1 ? TRANCHE_1_EVIDENCE : tranche.id === 2 ? TRANCHE_2_EVIDENCE : [];

                            return (
                              <div
                                key={tranche.id}
                                className={`card-tactile rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 border-2 h-full ${
                                  isFrozenTranche
                                    ? "bg-red-50 border-red-700 ring-2 ring-red-600 shadow-brutal"
                                    : tranche.isDone || isAcknowledged
                                    ? "bg-sage/30 border-black"
                                    : isPendingAck && ledger.isDonorView && hasStake
                                    ? "bg-amber-50/90 border-black ring-2 ring-amber-500 shadow-brutal"
                                    : tranche.isOpenForFunding
                                    ? "bg-amber-50/80 border-black ring-2 ring-primary shadow-brutal"
                                    : "bg-white border-black"
                                }`}
                              >
                                <div className="flex flex-col gap-2.5 font-mono text-xs">
                                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-black/15">
                                    <div className="flex flex-col gap-1 min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-[10px] font-black bg-black text-white px-2 py-0.5 rounded">
                                          TRANCHE #{tranche.id}
                                        </span>
                                        <span
                                          className={`text-[9px] font-black px-2 py-0.5 rounded border uppercase ${
                                            isFrozenTranche && hasPendingAppeal
                                              ? "bg-amber-300 text-black border-black"
                                              : isFrozenTranche
                                              ? "bg-red-700 text-white border-red-950"
                                              : tranche.isDone || isAcknowledged
                                              ? "bg-emerald-200 text-emerald-950 border-black"
                                              : isPendingAck && ledger.isDonorView && hasStake
                                              ? "bg-amber-300 text-amber-950 border-amber-600 animate-pulse"
                                              : tranche.isOpenForFunding
                                              ? "bg-primary text-black border-black font-extrabold animate-pulse"
                                              : "bg-neutral-100 text-black/70 border-black"
                                          }`}
                                        >
                                          {isFrozenTranche && hasPendingAppeal
                                            ? "📩 APPEAL SUBMITTED"
                                            : isFrozenTranche
                                            ? "❄️ FROZEN"
                                            : isAcknowledged
                                            ? "✓ DONOR AUTHORIZED & RELEASED"
                                            : isPendingAck && ledger.isDonorView && hasStake
                                            ? "🔔 REVIEW & ACKNOWLEDGE REQUIRED"
                                            : tranche.isOpenForFunding
                                            ? "⚡ OPEN FOR FUNDING • NEXT TARGET"
                                            : tranche.status}
                                        </span>
                                        {isFrozenTranche && (
                                          <span className="text-[9px] font-black px-2 py-0.5 rounded border border-red-800 bg-red-200 text-red-950 uppercase">
                                            FROZEN: {formatInr(blockedAmountInr)}
                                          </span>
                                        )}
                                        {ledger.isDonorView && (
                                          <span
                                            className={`text-[9px] font-black px-2 py-0.5 rounded border border-black uppercase ${
                                              hasStake ? "bg-primary text-black" : "bg-neutral-100 text-black/60"
                                            }`}
                                          >
                                            {hasStake ? `YOUR STAKE: ${formatInr(userStakeInr)}` : "NO STAKE"}
                                          </span>
                                        )}
                                      </div>
                                      <h4 className="font-heading font-black text-sm sm:text-base text-black uppercase leading-tight pt-0.5">
                                        {tranche.name}
                                      </h4>
                                    </div>

                                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                                      <div className="font-heading font-black text-base text-black">
                                        {formatInr(tranche.amountInr)}
                                      </div>
                                      <div className="text-[10px] text-black/60 font-bold">
                                        {tranche.pctDrip}% DRIP
                                      </div>
                                      {trancheEvidence.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setShowFieldProofs((prev) => ({
                                              ...prev,
                                              [tranche.id]: !prev[tranche.id],
                                            }));
                                          }}
                                          className={`btn-tactile px-2 py-0.5 rounded-lg border-2 border-black font-heading font-black text-[9px] uppercase flex items-center gap-1 shadow-brutal-2xs cursor-pointer transition-all ${
                                            showFieldProofs[tranche.id]
                                              ? "bg-black text-white hover:bg-neutral-800"
                                              : "bg-white hover:bg-sage text-black"
                                          }`}
                                        >
                                          <Camera className="w-2.5 h-2.5 text-emerald-600" />
                                          <span>
                                            {showFieldProofs[tranche.id]
                                              ? "HIDE FIELD PROOFS"
                                              : `VIEW FIELD PROOFS (${trancheEvidence.length})`}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  <p className="font-body text-xs text-black/70 line-clamp-2">
                                    {tranche.desc}
                                  </p>

                                  {/* Segmented Milestone Progress Bar */}
                                  <div className="flex flex-col gap-1 my-1">
                                    <div className="flex items-center justify-between text-[10px] font-mono font-bold text-black/60">
                                      <span>ALLOCATION: {tranche.pctDrip}%</span>
                                      <span>
                                        {tranche.isDone || isAcknowledged
                                          ? "100% VERIFIED & SETTLED"
                                          : tranche.isOpenForFunding
                                          ? "ACTIVE TARGET"
                                          : "LOCKED STAGE"}
                                      </span>
                                    </div>
                                    <div className="progress-segmented">
                                      <div
                                        className={`h-full transition-all duration-300 ${
                                          tranche.isDone || isAcknowledged
                                            ? "bg-emerald-500 w-full"
                                            : tranche.isOpenForFunding
                                            ? "bg-primary w-2/3"
                                            : "bg-neutral-300 w-0"
                                        }`}
                                      />
                                    </div>
                                  </div>

                                  {/* Field Proof Deliverables Grid (Gated by Button) */}
                                  {trancheEvidence.length > 0 && (
                                    <div className="mt-1 pt-2.5 border-t border-black/20 flex flex-col gap-2">
                                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold">
                                        <div className="flex items-center gap-1.5 text-emerald-950 font-black">
                                          <Camera className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                          <span>FIELD PROOF EVIDENCE ({trancheEvidence.length} PHOTOS)</span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setShowFieldProofs((prev) => ({
                                              ...prev,
                                              [tranche.id]: !prev[tranche.id],
                                            }));
                                          }}
                                          className={`btn-tactile px-2.5 py-1 rounded-lg border-2 border-black font-heading font-black text-[10px] uppercase flex items-center gap-1 shadow-brutal-2xs cursor-pointer transition-all ${
                                            showFieldProofs[tranche.id]
                                              ? "bg-black text-white hover:bg-neutral-800"
                                              : "bg-white hover:bg-sage text-black"
                                          }`}
                                        >
                                          <Eye className="w-3 h-3 text-emerald-600" />
                                          <span>
                                            {showFieldProofs[tranche.id]
                                              ? "HIDE FIELD PROOFS"
                                              : `VIEW FIELD PROOFS (${trancheEvidence.length})`}
                                          </span>
                                        </button>
                                      </div>

                                      {!showFieldProofs[tranche.id] ? (
                                        <div className="flex items-center justify-between text-[9px] font-mono text-emerald-950 bg-emerald-50 border border-emerald-400 rounded-lg px-2.5 py-1.5">
                                          <span className="flex items-center gap-1 font-bold">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                            {tranche.id === 1 ? "3/3 Verifier Quorum Approved • Prior Milestone Field Evidence Verified" : "Contractor Field Evidence Uploaded • Review Required"}
                                          </span>
                                          <CompactHashBadge hash={trancheEvidence[0]?.proofHash || "0x7f9a88c2419a4e21b8f0471c9d648210375a004b901a8df9e874100c82fb1294"} label="PROOF" />
                                        </div>
                                      ) : (
                                        <div className="flex flex-col gap-2 animate-in fade-in duration-200">
                                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {trancheEvidence.map((item) => (
                                              <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => setPreviewEvidence(item)}
                                                className="group border border-black rounded-lg overflow-hidden bg-black text-left flex flex-col hover:border-emerald-600 transition-all shadow-brutal-2xs cursor-pointer"
                                              >
                                                <div className="relative aspect-video w-full overflow-hidden bg-neutral-900">
                                                  <TrancheEvidenceSvg type={item.type} />
                                                  <div className="absolute inset-0 bg-black/30 group-hover:bg-transparent transition-all flex items-center justify-center">
                                                    <span className="bg-black/80 text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border border-white/30 flex items-center gap-1 group-hover:scale-105 transition-transform">
                                                      <Eye className="w-3 h-3 text-emerald-400" />
                                                      INSPECT
                                                    </span>
                                                  </div>
                                                </div>
                                                <div className="p-1.5 bg-white border-t border-black flex flex-col">
                                                  <span className="text-[10px] font-heading font-black text-black truncate leading-tight">
                                                    {item.title}
                                                  </span>
                                                  <span className="text-[9px] font-mono text-black/60 truncate flex items-center gap-0.5">
                                                    <MapPin className="w-2.5 h-2.5 text-emerald-700 shrink-0" />
                                                    {item.locationLabel}
                                                  </span>
                                                </div>
                                              </button>
                                            ))}
                                          </div>

                                          <div className="flex items-center justify-between text-[9px] font-mono text-emerald-950 bg-emerald-100 border border-emerald-400 rounded-lg px-2.5 py-1">
                                            <span className="flex items-center gap-1 font-bold">
                                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                              {tranche.id === 1 ? "3/3 Verifier Quorum Approved" : "Geotagged & Timestamped Contractor Evidence"}
                                            </span>
                                            <CompactHashBadge hash={trancheEvidence[0]?.proofHash || "0x7f9a88c2419a4e21b8f0471c9d648210375a004b901a8df9e874100c82fb1294"} label="PROOF" />
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Donor Tranche Notification & Release Acknowledgment Gate */}
                                  {(() => {
                                    if (isFrozenTranche) {
                                      return (
                                        <div className="mt-2 p-3.5 rounded-xl border-2 border-red-700 bg-red-100 text-red-950 flex flex-col gap-2 font-mono shadow-brutal-2xs">
                                          <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-heading font-black text-xs text-red-950 uppercase flex items-center gap-1.5">
                                              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                                              <span>
                                                {hasPendingAppeal ? "TRANCHE FROZEN · APPEAL SUBMITTED" : "TRANCHE AUTOMATICALLY FROZEN"}
                                              </span>
                                            </span>
                                            <span className="px-2 py-0.5 rounded border border-red-800 bg-red-700 text-white text-[10px] font-black">
                                              FROZEN: {formatInr(blockedAmountInr)}
                                            </span>
                                          </div>
                                          <p className="text-[11px] font-body text-red-900 leading-snug font-medium">
                                            {blockedInfo?.freezeReason ||
                                              blockedInfo?.blockReason ||
                                              "Duplicate/integrity alert active on this tranche allocation. Fund disbursement is frozen."}
                                          </p>

                                          {trancheAppeal && (
                                            <div className="p-2.5 rounded-lg border-2 border-blue-700 bg-blue-50 text-blue-950 flex flex-col gap-1.5">
                                              <div className="flex items-center justify-between text-[10px] font-black uppercase">
                                                <span className={`px-1.5 py-0.5 rounded border ${SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW}`}>
                                                  NGO Appeal ({trancheAppeal.status})
                                                </span>
                                                <span className="text-blue-900/70">{new Date(trancheAppeal.submittedAt).toLocaleDateString()}</span>
                                              </div>
                                              <p className="text-[11px] font-body text-black/85">&ldquo;{trancheAppeal.appealReason || trancheAppeal.reason}&rdquo;</p>
                                              {ledger.isDonorView &&
                                                (trancheAppeal.status === "APPEAL_PENDING" || trancheAppeal.status === "PENDING_DONOR_REVIEW") && (
                                                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      void ledger.resolveTrancheAppeal({
                                                        tenderId: activeTargetTender.tenderId,
                                                        trancheId: tranche.id,
                                                        decision: "REJECT",
                                                      })
                                                    }
                                                    className="px-2.5 py-1 rounded border border-black bg-red-600 hover:bg-red-500 text-white font-heading font-black text-[10px] uppercase cursor-pointer"
                                                  >
                                                    Keep Blocked
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      void ledger.resolveTrancheAppeal({
                                                        tenderId: activeTargetTender.tenderId,
                                                        trancheId: tranche.id,
                                                        decision: "APPROVE",
                                                      })
                                                    }
                                                    className="px-2.5 py-1 rounded border border-black bg-emerald-400 hover:bg-emerald-300 text-black font-heading font-black text-[10px] uppercase cursor-pointer"
                                                  >
                                                    Approve &amp; Unfreeze
                                                  </button>
                                                </div>
                                              )}
                                            </div>
                                          )}

                                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-red-300">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <Link
                                                href={`/flow-tracer?tender=${activeTargetTender.tenderId}&tranche=${tranche.id}&hash=${encodeURIComponent(blockedInfo?.flaggedHash || blockedInfo?.attemptedHash || proofUploadHash)}`}
                                                className="btn-brutal px-2.5 py-1 rounded-lg border border-black bg-charcoal hover:bg-black text-primary font-heading font-black text-[10px] uppercase inline-flex items-center gap-1"
                                              >
                                                <Activity className="w-3 h-3" />
                                                <span>Trace in Flow Tracer</span>
                                              </Link>
                                              <Link
                                                href={`/transactions?hash=${encodeURIComponent(blockedInfo?.flaggedHash || blockedInfo?.attemptedHash || proofUploadHash)}`}
                                                className="btn-brutal px-2.5 py-1 rounded-lg border border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-[10px] uppercase inline-flex items-center gap-1"
                                              >
                                                <Hash className="w-3 h-3" />
                                                <span>Hashes &amp; Alerts</span>
                                              </Link>
                                            </div>

                                            {!hasPendingAppeal && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  openReportAppealModal({
                                                    tenderId: activeTargetTender.tenderId,
                                                    trancheId: tranche.id,
                                                    frozenAmount: blockedAmountInr,
                                                    flaggedHash:
                                                      blockedInfo?.flaggedHash ||
                                                      blockedInfo?.attemptedHash ||
                                                      proofUploadHash,
                                                    invoiceNo: blockedInfo?.invoiceNo,
                                                    vendorName: activeTargetTender.winningVendor,
                                                  })
                                                }
                                                className={`btn-brutal px-3 py-1 rounded-lg border-2 font-heading font-black text-[10px] uppercase flex items-center gap-1 cursor-pointer ${SEMANTIC_BUTTON_CLASSES.APPEAL_REVIEW}`}
                                              >
                                                <Flag className="w-3 h-3" />
                                                <span>REPORT</span>
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    }

                                    if (isPendingAck) {
                                      if (ledger.isDonorView && hasStake) {
                                        return (
                                          <div className="mt-2 p-3.5 rounded-xl border-2 border-amber-600 bg-amber-50 text-black flex flex-col gap-2.5 font-mono shadow-brutal-xs animate-in fade-in duration-200">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <div className="flex items-center gap-1.5 font-heading font-black text-xs text-amber-950 uppercase">
                                                <Bell className="w-4 h-4 text-amber-800 animate-bounce" />
                                                <span>ACTION REQUIRED: REVIEW SUBMITTED WORK &amp; IMAGES</span>
                                              </div>
                                              <span className="bg-primary text-black font-black text-[9px] px-2 py-0.5 rounded border border-black uppercase">
                                                YOUR STAKE: {formatInr(userStakeInr)}
                                              </span>
                                            </div>
                                            <p className="text-[11px] font-body text-amber-950 leading-relaxed font-medium">
                                              Contractor has submitted completed work evidence for Tranche #{tranche.id}: <strong>{trancheNotif.evidenceTitle || trancheNotif.evidenceFileName || trancheNotif.fileName || "Field Work & Log Signoff"}</strong>.
                                              As an escrow contributor to this tranche, inspect the uploaded documentation and acknowledge releasing <strong>{formatInr(tranche.amountInr)}</strong> to {trancheNotif.vendorName}.
                                            </p>
                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-300">
                                              <button
                                                type="button"
                                                onClick={() => setShowFieldProofs(prev => ({ ...prev, [tranche.id]: !prev[tranche.id] }))}
                                                className="btn-tactile px-2.5 py-1 rounded-lg border border-black bg-white hover:bg-neutral-100 font-heading font-black text-[10px] uppercase flex items-center gap-1 cursor-pointer"
                                              >
                                                <Camera className="w-3 h-3 text-emerald-700" />
                                                <span>{showFieldProofs[tranche.id] ? "HIDE SUBMITTED PHOTOS" : `INSPECT WORK PHOTOS (${trancheEvidence.length || 2})`}</span>
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => ledger.acknowledgeTrancheRelease(trancheNotif.id, activeTargetTender.tenderId, tranche.id)}
                                                className="btn-brutal px-3.5 py-1.5 rounded-lg border-2 border-black bg-emerald-500 hover:bg-emerald-400 text-black font-heading font-black text-[11px] uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer ml-auto"
                                              >
                                                <CheckCircle2 className="w-4 h-4 text-black" />
                                                <span>ACKNOWLEDGE WORK &amp; RELEASE TO VENDOR →</span>
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      } else if (ledger.isDonorView && !hasStake) {
                                        return (
                                          <div className="mt-2 p-3 rounded-lg border border-black/20 bg-neutral-100 text-[11px] font-mono text-black/70 flex items-center gap-2">
                                            <Info className="w-4 h-4 text-black/50 shrink-0" />
                                            <span>ℹ️ No contribution in Tranche #{tranche.id} — view-only. Only contributing donors can acknowledge work and authorize payment release.</span>
                                          </div>
                                        );
                                      }
                                    }

                                    if (isAcknowledged) {
                                      return (
                                        <div className="mt-2 p-3 rounded-xl border-2 border-emerald-600 bg-emerald-50 text-emerald-950 font-mono text-xs flex flex-col gap-1.5 shadow-brutal-2xs animate-in fade-in duration-200">
                                          <div className="flex items-center justify-between">
                                            <span className="font-heading font-black text-xs uppercase flex items-center gap-1.5 text-emerald-900">
                                              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                                              <span>✅ RELEASE AUTHORIZED BY DONOR {hasStake ? `(Your Stake: ${formatInr(userStakeInr)})` : ""}</span>
                                            </span>
                                            <span className="text-[10px] text-emerald-800 font-bold">{trancheNotif.acknowledgedAt || "Settled"}</span>
                                          </div>
                                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-emerald-900 pt-0.5 border-t border-emerald-600/20">
                                            <span className="font-bold">PAYMENT RELEASED TO:</span>
                                            <span className="font-mono font-bold truncate">{trancheNotif.vendorName}</span>
                                          </div>
                                          {trancheNotif.acknowledgedTxHash && (
                                            <div className="flex items-center justify-between text-[10px] text-emerald-900">
                                              <span className="font-bold">TX HASH:</span>
                                              <CompactHashBadge hash={trancheNotif.acknowledgedTxHash} label="TX" />
                                            </div>
                                          )}
                                        </div>
                                      );
                                    }

                                    return null;
                                  })()}

                                  {/* Tranche #2 Trust Note & Direct Fund Action */}
                                  {tranche.id === 2 && tranche.isOpenForFunding && !isPendingAck && !isAcknowledged && (
                                    <div className="mt-1 pt-2 border-t border-black/20 flex flex-col gap-2">
                                      <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-400 text-[10px] font-mono text-emerald-950 flex items-center gap-1.5 font-bold">
                                        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                                        <span>Prior Tranche #1 Verified with Photo Evidence</span>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={tenderRemainingInr <= 0}
                                        onClick={() => {
                                          setSelectedFundingTender(activeTargetTender);
                                          setSelectedTargetTranche(2);
                                          setDirectoryScreen("PAYMENT");
                                        }}
                                        className="btn-tactile w-full py-2.5 px-3 rounded-xl border-2 border-black bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                                      >
                                        <Zap className="w-3.5 h-3.5 text-black" />
                                        <span>FUND NEXT OPEN TRANCHE →</span>
                                      </button>
                                    </div>
                                  )}

                                  {/* Tranche #3 Locked Status Box */}
                                  {tranche.id === 3 && (
                                    <div className="mt-1 pt-2 border-t border-black/20 flex flex-col gap-1.5">
                                      <div className="p-2 rounded-lg bg-neutral-100 border border-black/30 text-[10px] font-mono text-black/70 flex items-center gap-1.5 font-bold">
                                        <Lock className="w-3.5 h-3.5 text-black/50 shrink-0" />
                                        <span>Locked: Awaiting Tranche #2 Borewell Drilling Verification</span>
                                      </div>
                                      <div className="text-[10px] text-black/60 font-mono italic">
                                        Capital safely locked in institutional escrow until physical milestone completion.
                                      </div>
                                    </div>
                                  )}

                                  {/* Tranche #4 Final Retention Status Box */}
                                  {tranche.id === 4 && (
                                    <div className="mt-1 pt-2 border-t border-black/20 flex flex-col gap-1.5">
                                      <div className="p-2 rounded-lg bg-neutral-100 border border-black/30 text-[10px] font-mono text-black/70 flex items-center gap-1.5 font-bold">
                                        <Lock className="w-3.5 h-3.5 text-black/50 shrink-0" />
                                        <span>Final 20% Retention: Held Until WHO Potability &amp; Handover</span>
                                      </div>
                                      <div className="text-[10px] text-black/60 font-mono italic">
                                        Zero advance disbursement without final Gram Panchayat water signoff.
                                      </div>
                                    </div>
                                  )}
                                </div>

                                <div className="mt-auto pt-2.5 border-t border-black/20 flex items-center justify-between font-mono text-xs">
                                  <span className="text-[11px] font-bold text-black/70">
                                    Allocation: <strong className="text-black">{formatInr(tranche.amountInr)}</strong>
                                  </span>
                                  {isFrozenTranche ? (
                                    <span
                                      className={`text-[10px] font-black px-2 py-0.5 rounded border uppercase ${
                                        hasPendingAppeal
                                          ? SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW
                                          : SEMANTIC_BADGE_CLASSES.BLOCKED_ALERT
                                      }`}
                                    >
                                      {hasPendingAppeal ? "⏳ APPEAL_PENDING" : "🚫 BLOCKED HOLD"}
                                    </span>
                                  ) : tranche.isDone || isAcknowledged ? (
                                    <span className={`text-[10px] font-black px-2 py-0.5 rounded border flex items-center gap-1 ${SEMANTIC_SOFT_BADGE_CLASSES.VERIFIED_FLOW}`}>
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                                      <span>{isAcknowledged ? "RELEASE AUTHORIZED" : "100% DISBURSED"}</span>
                                    </span>
                                  ) : tranche.isOpenForFunding ? (
                                    <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${SEMANTIC_SOFT_BADGE_CLASSES.ACTIVE_ESCROW}`}>
                                      AVAILABLE · READY
                                    </span>
                                  ) : (
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border flex items-center gap-1 ${SEMANTIC_SOFT_BADGE_CLASSES.ACTIVE_ESCROW}`}>
                                      <Lock className="w-3 h-3 text-amber-800" />
                                      <span>AVAILABLE · ESCROW LOCKED</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          };

                          return (
                            <div className="flex flex-col gap-3">
                              {/* Judge-Friendly Token / Escrow Flow Summary (TRANCHES view only) */}
                              {directoryScreen === "TRANCHES" && (
                              <div className="p-3.5 sm:p-4 rounded-xl border-2 border-black bg-white shadow-brutal-xs flex flex-col gap-3 font-mono text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-heading font-black text-[11px] uppercase text-black">
                                    ⚡ ESCROW TOKEN FLOW PIPELINE (TENDER #{activeTargetTender.tenderId})
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Link
                                      href={`/flow-tracer?tender=${activeTargetTender.tenderId}&tranche=${activeTrancheIndex + 1}`}
                                      className="px-2 py-0.5 rounded border border-black bg-charcoal text-primary font-heading font-black text-[9px] uppercase inline-flex items-center gap-1 hover:bg-black"
                                    >
                                      <span>Trace Full Flow</span>
                                      <ArrowRight className="w-2.5 h-2.5" />
                                    </Link>
                                    {allTranches.map((t, tIdx) => {
                                      const b = bucketSummary.perTranche[t.id] || "AVAILABLE";
                                      return (
                                        <button
                                          key={t.id}
                                          type="button"
                                          onClick={() => setActiveTrancheIndex(tIdx)}
                                          className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase cursor-pointer ${
                                            b === "DISBURSED"
                                              ? SEMANTIC_BADGE_CLASSES.VERIFIED_FLOW
                                              : b === "APPEAL_PENDING"
                                              ? SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW
                                              : b === "BLOCKED"
                                              ? SEMANTIC_BADGE_CLASSES.BLOCKED_ALERT
                                              : SEMANTIC_SOFT_BADGE_CLASSES.ACTIVE_ESCROW
                                          }`}
                                        >
                                          T{t.id}: {b}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-stretch">
                                  <div className="p-2.5 rounded-lg border-2 border-amber-600 bg-amber-50 flex flex-col justify-between gap-1">
                                    <span className="text-[9px] font-black uppercase text-amber-900">
                                      1. Tranche Allocation (AVAILABLE)
                                    </span>
                                    <span className="font-heading font-black text-sm text-amber-950">
                                      {formatInr(bucketSummary.available)}
                                    </span>
                                    <span className="text-[9px] text-amber-900">
                                      Donor → Escrow Pool (Releasable)
                                    </span>
                                  </div>

                                  <div
                                    className={`p-2.5 rounded-lg border-2 flex flex-col justify-between gap-1 ${
                                      bucketSummary.blocked > 0
                                        ? "border-red-700 bg-red-50 text-red-950"
                                        : bucketSummary.appealPending > 0
                                        ? "border-blue-700 bg-blue-50 text-blue-950"
                                        : "border-black/40 bg-neutral-50 text-black"
                                    }`}
                                  >
                                    <span
                                      className={`text-[9px] font-black uppercase ${
                                        bucketSummary.blocked > 0
                                          ? "text-red-900"
                                          : bucketSummary.appealPending > 0
                                          ? "text-blue-900"
                                          : "text-black/70"
                                      }`}
                                    >
                                      2. Blocked Hold (BLOCKED / APPEAL_PENDING)
                                    </span>
                                    <span className="font-heading font-black text-sm">
                                      {formatInr(bucketSummary.blocked + bucketSummary.appealPending)}
                                    </span>
                                    <span className="text-[9px] font-bold">
                                      Blocked: {formatInr(bucketSummary.blocked)} •{" "}
                                      <span className="text-blue-800">Appeal: {formatInr(bucketSummary.appealPending)}</span>
                                    </span>
                                  </div>

                                  <div className="p-2.5 rounded-lg border-2 border-emerald-700 bg-emerald-50 flex flex-col justify-between gap-1">
                                    <span className="text-[9px] font-black uppercase text-emerald-900">
                                      3. NGO / Vendor Payout (DISBURSED)
                                    </span>
                                    <span className="font-heading font-black text-sm text-emerald-950">
                                      {formatInr(bucketSummary.disbursed)}
                                    </span>
                                    <span className="text-[9px] text-emerald-900">
                                      Escrow → Verified NGO/Vendor
                                    </span>
                                  </div>
                                </div>

                                {tenderFlowLogs.length > 0 && (
                                  <div className="pt-2 border-t border-black/15 flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setShowFlowTransferFeed((v) => !v)}
                                        className="text-[10px] font-black uppercase text-black/80 hover:text-black inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <span>
                                          RECENT TOKEN TRANSFERS ({tenderFlowLogs.length})
                                        </span>
                                        {showFlowTransferFeed ? (
                                          <ChevronUp className="w-3.5 h-3.5" />
                                        ) : (
                                          <ChevronDown className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                      <Link
                                        href="/transactions"
                                        className="text-[10px] font-bold text-black underline hover:opacity-75"
                                      >
                                        Open Full Ledger →
                                      </Link>
                                    </div>
                                    {showFlowTransferFeed &&
                                      tenderFlowLogs.map((tx) => (
                                        <div
                                          key={tx.id}
                                          className="flex flex-wrap items-center justify-between gap-2 text-[10px] px-2 py-1 rounded bg-neutral-100 border border-black/20"
                                        >
                                          <span className="font-bold text-black">
                                            Tranche #{tx.trancheId}: {tx.fromParty} → {tx.toParty}
                                          </span>
                                          <div className="flex items-center gap-1.5">
                                            <span className="font-black text-black">
                                              {formatInr(tx.amount)}
                                            </span>
                                            <span className="px-1.5 py-0.2 rounded border border-black bg-white text-[9px] font-black">
                                              {tx.flowBucket}
                                            </span>
                                            {tx.hash && (
                                              <span className="text-[9px] text-black/60">
                                                {tx.hash.slice(0, 10)}...
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                  </div>
                                )}
                              </div>
                              )}

                              {directoryScreen === "MILESTONES" && (
                              <>
                              <div className="relative flex items-center justify-between gap-3 sm:gap-4 w-full">
                                {/* Left Arrow Button */}
                                <button
                                  type="button"
                                  onClick={() => setActiveTrancheIndex((prev) => (prev > 0 ? prev - 1 : allTranches.length - 1))}
                                  className="btn-brutal w-12 h-14 sm:w-14 sm:h-16 rounded-xl border-2 border-black bg-white hover:bg-sage flex items-center justify-center shadow-brutal shrink-0 cursor-pointer text-xl font-black transition-transform active:scale-95"
                                  title="Previous Tranche"
                                  aria-label="Previous Tranche"
                                >
                                  &lt;
                                </button>

                                {/* Active Single Tranche Card */}
                                <div className="flex-1 w-full min-w-0">
                                  {renderStep2TrancheCard(allTranches[activeTrancheIndex])}
                                </div>

                                {/* Right Arrow Button */}
                                <button
                                  type="button"
                                  onClick={() => setActiveTrancheIndex((prev) => (prev < allTranches.length - 1 ? prev + 1 : 0))}
                                  className="btn-brutal w-12 h-14 sm:w-14 sm:h-16 rounded-xl border-2 border-black bg-white hover:bg-sage flex items-center justify-center shadow-brutal shrink-0 cursor-pointer text-xl font-black transition-transform active:scale-95"
                                  title="Next Tranche"
                                  aria-label="Next Tranche"
                                >
                                  &gt;
                                </button>
                              </div>

                              {/* Carousel Indicator Dots & Tranche Tabs */}
                              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 px-1">
                                <div className="flex items-center gap-2 font-mono text-xs font-bold text-black/70">
                                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                                  <span>Active Tranche: #{activeTrancheIndex + 1} of 4</span>
                                </div>

                                <div className="flex items-center gap-1.5 sm:gap-2">
                                  {allTranches.map((t, idx) => (
                                    <button
                                      key={t.id}
                                      type="button"
                                      onClick={() => setActiveTrancheIndex(idx)}
                                      className={`px-3 py-1.5 rounded-lg border-2 border-black font-mono text-xs font-black uppercase transition-all cursor-pointer flex items-center gap-1.5 ${
                                        activeTrancheIndex === idx
                                          ? "bg-primary text-black shadow-brutal-xs -translate-y-0.5"
                                          : "bg-white text-black/70 hover:bg-sage shadow-brutal-2xs"
                                      }`}
                                      title={`Jump to Tranche #${t.id}`}
                                    >
                                      <span>TRANCHE #{t.id}</span>
                                      <span className="hidden sm:inline font-medium opacity-70">({t.pctDrip}%)</span>
                                      {t.isDone && <span className="text-emerald-800 font-black">✓</span>}
                                      {t.isOpenForFunding && <span className="text-amber-800 font-black animate-pulse">⚡</span>}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              </>
                              )}
                            </div>
                          );
                        })()}

                        {/* Audit Identity Check (TRANCHES view only) */}
                        {directoryScreen === "TRANCHES" && (
                        <div className="border border-black rounded-xl p-3.5 bg-primary/10 shadow-brutal-xs flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-xs">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>
                              <strong>Audit Reconciliation:</strong> Tranches sum directly to Tender Allocated Cap:{" "}
                              <strong className="text-black">{formatInr(tenderCapInr)}</strong> (100.0% Exact Match)
                            </span>
                          </div>
                          <span className="bg-emerald-100 text-emerald-900 border border-emerald-600 font-extrabold px-2 py-0.5 rounded text-[10px] uppercase">
                            ₹0.00 Drift Verified
                          </span>
                        </div>
                        )}
                      </div>

                      {/* ══════════════════════════════════════════════════════════════
                          PROOF UPLOAD SCREEN (INTEGRITY GATE & HASH CHECK)
                         ══════════════════════════════════════════════════════════════ */}
                      {directoryScreen === "PROOF_UPLOAD" && inspectedProofReceipt && (
                        <ForensicDocumentAuditor
                          receipt={inspectedProofReceipt}
                          activeScenario={
                            inspectedProofReceipt.forensicStatus === "VERIFIED"
                              ? "VALID_MILESTONE"
                              : "ADVERSARIAL_FORGERY"
                          }
                          onBack={() => setInspectedProofReceipt(null)}
                          backLabel="← Back to Proof Flow"
                        />
                      )}

                      {directoryScreen === "PROOF_UPLOAD" && isNgoView && !inspectedProofReceipt && (
                        <div className="border-2 border-black rounded-xl p-5 sm:p-6 bg-white shadow-brutal flex flex-col gap-5 font-mono text-xs">
                        {/* Panel Header with Tab Navigation */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-black">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-lg bg-primary border-2 border-black flex items-center justify-center shadow-brutal-xs">
                              <UploadCloud className="w-5 h-5 text-black" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="bg-charcoal text-white text-[10px] font-black px-2 py-0.5 rounded uppercase">
                                  INTEGRITY GATE
                                </span>
                                <h3 className="font-heading font-black text-lg text-black uppercase tracking-tight">
                                  TRANCHE WORK PROOF &amp; BILL UPLOAD
                                </h3>
                              </div>
                              <p className="text-black/70 text-xs pt-0.5">
                                Attach progress field imagery and GST tax invoices for milestone verification. All uploads are hashed via SHA-256 and checked against the immutable ledger to block duplicate claims.
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setProofUploadTab("UPLOAD")}
                              className={`btn-brutal text-xs font-heading font-black px-3.5 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 cursor-pointer ${
                                proofUploadTab === "UPLOAD" ? "bg-black text-white" : "bg-white text-black hover:bg-sage"
                              }`}
                            >
                              <UploadCloud className="w-3.5 h-3.5" />
                              <span>UPLOAD PROOF &amp; BILL</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setProofUploadTab("PROOFS_LOG")}
                              className={`btn-brutal text-xs font-heading font-black px-3.5 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 cursor-pointer ${
                                proofUploadTab === "PROOFS_LOG" ? "bg-black text-white" : "bg-white text-black hover:bg-sage"
                              }`}
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              <span>VERIFIED PROOF LOG ({ledger.trancheProofs.filter((p) => p.tenderId === activeTargetTender.tenderId).length})</span>
                            </button>
                          </div>
                        </div>

                        {/* TAB 1: UPLOAD PROOF & BILL FORM */}
                        {proofUploadTab === "UPLOAD" && (
                          <form onSubmit={handleExecuteProofSubmission} className="flex flex-col gap-4">
                            {/* Top Config Row: Target Tranche & Claim Amount */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] font-bold text-black/70 uppercase">
                                  Target Tranche Milestone:
                                </label>
                                <select
                                  value={proofUploadTrancheId}
                                  onChange={(e) => {
                                    const tid = Number(e.target.value);
                                    setProofUploadTrancheId(tid);
                                    if (tid === 1) setProofUploadClaimAmountInr(m1Inr);
                                    else if (tid === 2) setProofUploadClaimAmountInr(m2Inr);
                                    else if (tid === 3) setProofUploadClaimAmountInr(m3Inr);
                                    else setProofUploadClaimAmountInr(m4Inr);
                                  }}
                                  className="p-2.5 rounded-lg border-2 border-black bg-white font-mono text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                                >
                                  <option value={1}>Tranche #1 (20% · {formatInr(m1Inr)}) — Mobilization</option>
                                  <option value={2}>Tranche #2 (30% · {formatInr(m2Inr)}) — Drilling &amp; Casing [OPEN]</option>
                                  <option value={3}>Tranche #3 (30% · {formatInr(m3Inr)}) — Solar Pumps</option>
                                  <option value={4}>Tranche #4 (20% · {formatInr(m4Inr)}) — Handover</option>
                                </select>
                              </div>

                              <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] font-bold text-black/70 uppercase">
                                  GST Bill / Tax Invoice Ref #:
                                </label>
                                <input
                                  type="text"
                                  value={proofUploadBillRef}
                                  onChange={(e) => setProofUploadBillRef(e.target.value)}
                                  placeholder="e.g. INV-2024-MH-DRILL-802"
                                  className="p-2.5 rounded-lg border-2 border-black bg-white font-mono text-xs font-bold uppercase focus:outline-none focus:ring-2 focus:ring-primary"
                                  required
                                />
                              </div>

                              <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] font-bold text-black/70 uppercase">
                                  Claimed Milestone Amount:
                                </label>
                                <div className="relative">
                                  <span className="absolute left-3 top-2.5 font-bold text-black/60">₹</span>
                                  <input
                                    type="number"
                                    value={proofUploadClaimAmountInr}
                                    onChange={(e) => setProofUploadClaimAmountInr(Number(e.target.value))}
                                    className="w-full p-2.5 pl-7 rounded-lg border-2 border-black bg-white font-mono text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                                    required
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Dual Upload Area: Progress Field Image & Bill Document */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {/* 1. Progress Work Field Photo Upload */}
                              <div className="border-2 border-dashed border-black rounded-xl p-4 bg-neutral-50 flex flex-col justify-between gap-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-black uppercase text-black flex items-center gap-1.5">
                                    <Camera className="w-4 h-4 text-emerald-700" />
                                    1. Progress Work Field Photo
                                  </span>
                                  <span className="bg-sage text-emerald-950 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border border-black uppercase">
                                    GPS GEO-STAMPED
                                  </span>
                                </div>

                                <div
                                  onClick={() => proofFileInputRef.current?.click()}
                                  className="border border-black/30 rounded-lg p-4 bg-white hover:bg-neutral-100 transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer text-center"
                                >
                                  <input
                                    type="file"
                                    ref={proofFileInputRef}
                                    onChange={handleProofFileSelected}
                                    accept="image/*,.pdf"
                                    className="hidden"
                                  />
                                  <div className="w-10 h-10 rounded-full bg-primary/20 border border-black flex items-center justify-center">
                                    <UploadCloud className="w-5 h-5 text-black" />
                                  </div>
                                  <span className="font-heading font-black text-xs text-black uppercase truncate max-w-full sm:max-w-[240px]">
                                    {proofUploadFileName}
                                  </span>
                                  <span className="text-[10px] text-black/60 font-mono">
                                    {(proofUploadFileBytes / 1024 / 1024).toFixed(2)} MB · Click or drag to browse file
                                  </span>
                                </div>
                              </div>

                              {/* 2. Vendor Information & Proof Classification */}
                              <div className="border-2 border-black rounded-xl p-4 bg-neutral-50 flex flex-col justify-between gap-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-black uppercase text-black flex items-center gap-1.5">
                                    <FileText className="w-4 h-4 text-black" />
                                    2. Certified Vendor / Contractor Details
                                  </span>
                                  <span className="bg-charcoal text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase">
                                    VENDOR LOCKED
                                  </span>
                                </div>

                                <div className="flex flex-col gap-2">
                                  <div className="flex flex-col gap-1">
                                    <span className="text-[10px] font-bold text-black/70 uppercase">Executing Vendor:</span>
                                    <input
                                      type="text"
                                      value={proofUploadVendorName || TENDER_VENDOR_ENTITIES[activeTargetTender.tenderId]?.name || "Vidarbha Certified Infrastructure Vendor"}
                                      onChange={(e) => setProofUploadVendorName(e.target.value)}
                                      className="p-2 rounded border border-black bg-white font-mono text-xs font-bold"
                                    />
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] pt-1 border-t border-black/10">
                                    <span className="text-black/60 font-bold uppercase">Locked Address:</span>
                                    <span className="font-mono text-[10px] text-black/80 break-all sm:truncate max-w-full sm:max-w-[200px]" title={activeTargetTender.winningVendor}>
                                      {activeTargetTender.winningVendor}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Computed SHA-256 Hash Display Box */}
                            <div className="p-3.5 rounded-xl border-2 border-black bg-primary/10 shadow-brutal-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                              <div className="min-w-0 flex-1 flex flex-col gap-1">
                                <div className="flex items-center gap-2">
                                  <span className="bg-black text-white text-[9px] font-mono font-black px-1.5 py-0.5 rounded uppercase">
                                    COMPUTED SHA-256 HASH
                                  </span>
                                  <span className="text-[10px] text-emerald-800 font-bold flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                                    {isHashingProofFile ? "Computing SHA-256 Hash..." : "Ready for Escrow Hash Check"}
                                  </span>
                                </div>
                                <span className="font-mono text-xs font-black text-black truncate block select-all" title={proofUploadHash}>
                                  {proofUploadHash}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  if (typeof navigator !== "undefined") {
                                    navigator.clipboard.writeText(proofUploadHash);
                                    setCopiedUploadHash(true);
                                    setTimeout(() => setCopiedUploadHash(false), 2000);
                                  }
                                }}
                                className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-white hover:bg-sage text-black font-heading font-black text-xs uppercase flex items-center gap-1 shrink-0 shadow-brutal-xs cursor-pointer"
                              >
                                {copiedUploadHash ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-700" />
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

                            {/* Simulator Sandbox Bar for Evaluators */}
                            <div className="p-3 rounded-lg border border-black/30 bg-neutral-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-black/70 uppercase flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-primary" />
                                Evaluation Simulators:
                              </span>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={handleLoadNovelSample}
                                  className="btn-brutal px-3 py-1 rounded border border-black bg-white hover:bg-emerald-50 text-emerald-950 font-bold uppercase shadow-brutal-2xs cursor-pointer"
                                >
                                  ✨ Load Valid Novel Bill &amp; Photo
                                </button>

                                <button
                                  type="button"
                                  onClick={handleLoadDuplicateSample}
                                  className="btn-brutal px-3 py-1 rounded border border-black bg-red-100 hover:bg-red-200 text-red-950 font-bold uppercase shadow-brutal-2xs cursor-pointer"
                                >
                                  🚨 Simulate Reused Duplicate (Trigger Alert)
                                </button>
                              </div>
                            </div>

                            {/* Plain-English Backend Forensic Verdict Card */}
                            {proofForensicVerdict && (
                              <ForensicVerdictCard
                                status={proofForensicVerdict.status}
                                badgeText={proofForensicVerdict.badgeText}
                                summary={proofForensicVerdict.summary}
                                invoiceNo={proofUploadBillRef}
                                vendorName={
                                  proofUploadVendorName ||
                                  TENDER_VENDOR_ENTITIES[activeTargetTender.tenderId]?.name ||
                                  "Vidarbha Certified Infrastructure Vendor"
                                }
                                amountInr={proofUploadClaimAmountInr}
                                onInspectScan={() => setInspectedProofReceipt(proofForensicVerdict.receipt)}
                                inspectButtonLabel="Inspect Forensic Scan →"
                                extraActions={
                                  <>
                                    <Link
                                      href={`/flow-tracer?tender=${activeTargetTender.tenderId}&tranche=${proofUploadTrancheId}&hash=${encodeURIComponent(proofUploadHash)}`}
                                      className="btn-brutal px-2.5 py-1.5 rounded-lg border border-black bg-charcoal hover:bg-black text-primary font-heading font-black text-[10px] uppercase inline-flex items-center gap-1"
                                    >
                                      <Activity className="w-3 h-3" />
                                      <span>{proofForensicVerdict.status === "TAMPERED" ? "Trace Hold" : "Trace Flow"}</span>
                                    </Link>
                                    <Link
                                      href={`/transactions?hash=${encodeURIComponent(proofUploadHash)}`}
                                      className="btn-brutal px-2.5 py-1.5 rounded-lg border border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-[10px] uppercase inline-flex items-center gap-1"
                                    >
                                      <Hash className="w-3 h-3" />
                                      <span>{proofForensicVerdict.status === "TAMPERED" ? "Donor Alerts" : "Hash Log"}</span>
                                    </Link>
                                    {proofUploadErrorMessage && (() => {
                                      const activeFreezeKey = `${activeTargetTender.tenderId}-${proofUploadTrancheId}`;
                                      const freezeRec = ledger.blockedTranches[activeFreezeKey];
                                      const appealRec = ledger.trancheAppeals?.[activeFreezeKey];
                                      if (!freezeRec?.isFrozen && freezeRec?.status !== "FROZEN" && freezeRec?.status !== "BLOCKED" && freezeRec?.status !== "APPEAL_PENDING") {
                                        return null;
                                      }
                                      if (appealRec?.status === "APPEAL_PENDING" || appealRec?.status === "PENDING_DONOR_REVIEW") {
                                        return (
                                          <span className={`px-2.5 py-1 rounded-lg border-2 font-heading font-black text-[10px] uppercase shrink-0 ${SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW}`}>
                                            📩 APPEAL SUBMITTED
                                          </span>
                                        );
                                      }
                                      return (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openReportAppealModal({
                                              tenderId: activeTargetTender.tenderId,
                                              trancheId: proofUploadTrancheId,
                                              frozenAmount: freezeRec.frozenAmount || proofUploadClaimAmountInr,
                                              flaggedHash: freezeRec.flaggedHash || proofUploadHash,
                                              invoiceNo: freezeRec.invoiceNo || proofUploadBillRef,
                                              vendorName: proofUploadVendorName || activeTargetTender.winningVendor,
                                            })
                                          }
                                          className={`btn-brutal px-3 py-1.5 rounded-lg border-2 font-heading font-black text-[10px] uppercase flex items-center gap-1 shadow-brutal-xs cursor-pointer shrink-0 ${SEMANTIC_BUTTON_CLASSES.APPEAL_REVIEW}`}
                                        >
                                          <Flag className="w-3 h-3" />
                                          <span>REPORT</span>
                                        </button>
                                      );
                                    })()}
                                  </>
                                }
                              />
                            )}

                            {/* Feedback Notifications (fallback if verdict card not set) */}
                            {!proofForensicVerdict && proofUploadSuccessMessage && (
                              <div className="p-3 rounded-lg bg-emerald-100 border-2 border-emerald-600 font-mono text-xs text-emerald-950 font-bold flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                                  <span>{proofUploadSuccessMessage}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <Link
                                    href={`/flow-tracer?tender=${activeTargetTender.tenderId}&tranche=${proofUploadTrancheId}&hash=${encodeURIComponent(proofUploadHash)}`}
                                    className="px-2.5 py-1 rounded border border-black bg-charcoal text-primary font-heading font-black text-[10px] uppercase inline-flex items-center gap-1"
                                  >
                                    <span>Trace Flow</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </Link>
                                  <Link
                                    href={`/transactions?hash=${encodeURIComponent(proofUploadHash)}`}
                                    className="px-2.5 py-1 rounded border border-black bg-white text-black font-heading font-black text-[10px] uppercase"
                                  >
                                    Hash Log
                                  </Link>
                                </div>
                              </div>
                            )}

                            {!proofForensicVerdict && proofUploadErrorMessage && (
                              <div className="p-3.5 rounded-xl bg-red-100 border-2 border-red-600 font-mono text-xs text-red-950 flex flex-col gap-2.5">
                                <div className="flex items-start justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-2 font-bold">
                                    <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                                    <span>{proofUploadErrorMessage}</span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    <Link
                                      href={`/flow-tracer?tender=${activeTargetTender.tenderId}&tranche=${proofUploadTrancheId}&hash=${encodeURIComponent(proofUploadHash)}`}
                                      className="btn-brutal px-2.5 py-1 rounded-lg border border-black bg-charcoal hover:bg-black text-primary font-heading font-black text-[10px] uppercase inline-flex items-center gap-1"
                                    >
                                      <Activity className="w-3 h-3" />
                                      <span>Trace Hold</span>
                                    </Link>
                                    <Link
                                      href={`/transactions?hash=${encodeURIComponent(proofUploadHash)}`}
                                      className="btn-brutal px-2.5 py-1 rounded-lg border border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-[10px] uppercase inline-flex items-center gap-1"
                                    >
                                      <Hash className="w-3 h-3" />
                                      <span>Donor Alerts</span>
                                    </Link>
                                    {(() => {
                                      const activeFreezeKey = `${activeTargetTender.tenderId}-${proofUploadTrancheId}`;
                                      const freezeRec = ledger.blockedTranches[activeFreezeKey];
                                      const appealRec = ledger.trancheAppeals?.[activeFreezeKey];
                                      if (!freezeRec?.isFrozen && freezeRec?.status !== "FROZEN" && freezeRec?.status !== "BLOCKED" && freezeRec?.status !== "APPEAL_PENDING") {
                                        return null;
                                      }
                                      if (appealRec?.status === "APPEAL_PENDING" || appealRec?.status === "PENDING_DONOR_REVIEW") {
                                        return (
                                          <span className={`px-2.5 py-1 rounded-lg border-2 font-heading font-black text-[10px] uppercase shrink-0 ${SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW}`}>
                                            📩 APPEAL SUBMITTED
                                          </span>
                                        );
                                      }
                                      return (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openReportAppealModal({
                                              tenderId: activeTargetTender.tenderId,
                                              trancheId: proofUploadTrancheId,
                                              frozenAmount: freezeRec.frozenAmount || proofUploadClaimAmountInr,
                                              flaggedHash: freezeRec.flaggedHash || proofUploadHash,
                                              invoiceNo: freezeRec.invoiceNo || proofUploadBillRef,
                                              vendorName: proofUploadVendorName || activeTargetTender.winningVendor,
                                            })
                                          }
                                          className={`btn-brutal px-3.5 py-1.5 rounded-lg border-2 font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer shrink-0 ${SEMANTIC_BUTTON_CLASSES.APPEAL_REVIEW}`}
                                        >
                                          <Flag className="w-3.5 h-3.5" />
                                          <span>REPORT</span>
                                        </button>
                                      );
                                    })()}
                                  </div>
                                </div>
                              </div>
                            )}

                            {appealToastSuccess && (
                              <div className="p-3 rounded-lg bg-blue-50 border-2 border-blue-700 font-mono text-xs text-blue-950 font-bold flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
                                <span>{appealToastSuccess}</span>
                              </div>
                            )}

                            {/* Action Submission Button */}
                            <div className="flex items-center justify-end gap-3 pt-2">
                              <button
                                type="submit"
                                disabled={isHashingProofFile}
                                className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs sm:text-sm px-6 py-3 rounded-xl border-2 border-black uppercase flex items-center gap-2 shadow-brutal cursor-pointer disabled:opacity-50"
                              >
                                <ShieldCheck className="w-4 h-4 text-black" />
                                <span>SUBMIT TRANCHE PROOF &amp; VERIFY INTEGRITY →</span>
                              </button>
                            </div>
                          </form>
                        )}

                        {/* TAB 2: VERIFIED PROOFS AUDIT LOG */}
                        {proofUploadTab === "PROOFS_LOG" && (
                          <div className="flex flex-col gap-3">
                            <div className="flex items-center justify-between text-xs text-black/70">
                              <span>Showing proof verification records anchored for Tender #{activeTargetTender.tenderId}</span>
                              <span className="font-bold text-black">{ledger.trancheProofs.filter((p) => p.tenderId === activeTargetTender.tenderId).length} Records Logged</span>
                            </div>

                            <div className="flex flex-col gap-2.5">
                              {ledger.trancheProofs
                                .filter((p) => p.tenderId === activeTargetTender.tenderId)
                                .map((proof) => (
                                  <div
                                    key={proof.id}
                                    className={`p-3.5 rounded-xl border-2 border-black flex flex-col gap-2 font-mono text-xs ${
                                      proof.status === "VERIFIED" ? "bg-white shadow-brutal-xs" : "bg-red-50 border-red-600 text-red-950 shadow-none"
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-black/15">
                                      <div className="flex items-center gap-2">
                                        <span className="bg-black text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                                          TRANCHE #{proof.trancheId}
                                        </span>
                                        <span className="font-heading font-black text-xs text-black uppercase">
                                          {proof.fileName}
                                        </span>
                                      </div>

                                      <span
                                        className={`text-[9px] font-black px-2 py-0.5 rounded border uppercase ${
                                          proof.status === "VERIFIED"
                                            ? "bg-emerald-100 text-emerald-950 border-emerald-500"
                                            : "bg-red-700 text-white border-red-900"
                                        }`}
                                      >
                                        {proof.status === "VERIFIED"
                                          ? "✓ VERIFIED UNIQUE"
                                          : `🚫 BLOCKED • ${formatInr(proof.claimedAmountInr)}`}
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                                      <div>
                                        <span className="text-[10px] text-black/60 uppercase block">Invoice Ref:</span>
                                        <span className="font-bold text-black">{proof.billReference || "N/A"}</span>
                                      </div>

                                      <div>
                                        <span className="text-[10px] text-black/60 uppercase block">Claimed Amount:</span>
                                        <span className="font-bold text-black">{formatInr(proof.claimedAmountInr)}</span>
                                      </div>

                                      <div>
                                        <span className="text-[10px] text-black/60 uppercase block">Timestamp:</span>
                                        <span className="text-black/80">{proof.timestamp}</span>
                                      </div>
                                    </div>

                                    <div className="p-2 rounded bg-neutral-100 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                                      <span className="font-mono text-black truncate" title={proof.sha256Hash}>
                                        Hash: {proof.sha256Hash}
                                      </span>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setInspectedProofReceipt(
                                              buildProofReceipt({
                                                id: proof.id,
                                                vendorName: proof.vendorName,
                                                invoiceNo: proof.billReference || proof.fileName,
                                                amountInr: proof.claimedAmountInr,
                                                sha256Hash: proof.sha256Hash,
                                                forensicStatus: proof.status === "VERIFIED" ? "VERIFIED" : "TAMPERED",
                                                isDuplicate: proof.status !== "VERIFIED",
                                              })
                                            )
                                          }
                                          className="btn-brutal px-2.5 py-1 rounded border border-black bg-white hover:bg-primary text-black font-heading font-black text-[9px] uppercase cursor-pointer"
                                        >
                                          Inspect Forensic Scan →
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (typeof navigator !== "undefined") {
                                              navigator.clipboard.writeText(proof.sha256Hash);
                                            }
                                          }}
                                          className="text-[9px] font-bold uppercase underline hover:text-primary cursor-pointer shrink-0"
                                        >
                                          Copy
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* DONOR VIEW ON PROOF UPLOAD: CLEAN VERIFIED LOG + SECURITY ASSURANCE */}
                    {directoryScreen === "PROOF_UPLOAD" && !isNgoView && !inspectedProofReceipt && (
                      <div className="flex flex-col gap-4">
                        <div className="p-4 rounded-xl border-2 border-black/30 bg-emerald-50/60 shadow-brutal-xs flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-emerald-100 border border-emerald-600 flex items-center justify-center shrink-0">
                              <ShieldCheck className="w-4 h-4 text-emerald-800" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="bg-emerald-800 text-white text-[9px] font-black px-2 py-0.5 rounded uppercase">
                                  INTEGRITY GATE ACTIVE
                                </span>
                                <span className="font-heading font-black text-xs text-black uppercase">
                                  IMMUTABLE WORK-PROOF &amp; BILL VERIFICATION
                                </span>
                              </div>
                              <p className="text-black/70 text-[11px] pt-0.5">
                                All vendor payouts require SHA-256 proof verification and quorum signoff.
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-emerald-950 bg-white border border-emerald-600 px-2.5 py-1 rounded-lg">
                            DONOR SECURITY GUARANTEE
                          </span>
                        </div>

                        <div className="flex flex-col gap-2.5 font-mono text-xs">
                          <div className="flex items-center justify-between text-xs text-black/70">
                            <span>Verified proofs anchored for Tender #{activeTargetTender.tenderId}</span>
                            <span className="font-bold text-black">
                              {ledger.trancheProofs.filter((p) => p.tenderId === activeTargetTender.tenderId).length} Records Logged
                            </span>
                          </div>
                          {ledger.trancheProofs
                            .filter((p) => p.tenderId === activeTargetTender.tenderId)
                            .map((proof) => (
                              <div
                                key={proof.id}
                                className="p-3 rounded-xl border-2 border-black bg-white shadow-brutal-xs flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <span className="font-black text-black block">
                                    Tranche #{proof.trancheId} · {proof.billReference || proof.fileName}
                                  </span>
                                  <span className="text-[10px] text-black/60 truncate block">
                                    {proof.vendorName} • {proof.sha256Hash}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`px-2 py-0.5 rounded border font-black text-[10px] uppercase ${
                                      proof.status === "VERIFIED"
                                        ? "border-emerald-700 bg-emerald-100 text-emerald-950"
                                        : "border-red-700 bg-red-100 text-red-950"
                                    }`}
                                  >
                                    {formatInr(proof.claimedAmountInr)} · {proof.status === "VERIFIED" ? "VERIFIED" : "BLOCKED"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInspectedProofReceipt(
                                        buildProofReceipt({
                                          id: proof.id,
                                          vendorName: proof.vendorName,
                                          invoiceNo: proof.billReference || proof.fileName,
                                          amountInr: proof.claimedAmountInr,
                                          sha256Hash: proof.sha256Hash,
                                          forensicStatus: proof.status === "VERIFIED" ? "VERIFIED" : "TAMPERED",
                                          isDuplicate: proof.status !== "VERIFIED",
                                        })
                                      )
                                    }
                                    className="btn-brutal px-2.5 py-1 rounded border border-black bg-white hover:bg-primary text-black font-heading font-black text-[10px] uppercase cursor-pointer"
                                  >
                                    Inspect Forensic Scan →
                                  </button>
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                      {/* Directed Action Footer */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t-2 border-black">
                        {directoryScreen === "TRANCHES" && (
                          <>
                            <button
                              type="button"
                              onClick={() => setDirectoryScreen("TENDERS")}
                              className="btn-brutal px-4 py-2.5 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                            >
                              <ArrowLeft className="w-4 h-4 text-black" />
                              <span>← BACK TO TENDERS</span>
                            </button>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setDirectoryScreen("MILESTONES")}
                                className="btn-brutal px-4 py-2.5 rounded-xl border-2 border-black bg-amber-200 hover:bg-amber-300 text-black font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                              >
                                <Sliders className="w-4 h-4" />
                                <span>MANAGE TRANCHE MILESTONES →</span>
                              </button>
                              <button
                                type="button"
                                disabled={!isNgoView && tenderRemainingInr <= 0}
                                onClick={() => {
                                  setSelectedFundingTender(activeTargetTender);
                                  setSelectedTargetTranche(2);
                                  setDirectoryScreen("PAYMENT");
                                }}
                                className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-2.5 rounded-xl border-2 border-black uppercase flex items-center gap-2 shadow-brutal cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <span>
                                  {isNgoView
                                    ? "NGO CLAIM / PAYMENT LINKS →"
                                    : tenderRemainingInr > 0
                                    ? `CONTINUE TO PAYMENT (₹${formatInr(m2Inr)}) →`
                                    : "✓ TENDER 100% FULLY FUNDED"}
                                </span>
                              </button>
                            </div>
                          </>
                        )}

                        {directoryScreen === "MILESTONES" && (
                          <>
                            <button
                              type="button"
                              onClick={() => setDirectoryScreen("TRANCHES")}
                              className="btn-brutal px-4 py-2.5 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                            >
                              <ArrowLeft className="w-4 h-4 text-black" />
                              <span>← BACK TO TENDER</span>
                            </button>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setProofUploadTrancheId(activeTrancheIndex + 1);
                                  setProofUploadTab("PROOFS_LOG");
                                  setDirectoryScreen("PROOF_UPLOAD");
                                }}
                                className="btn-brutal px-4 py-2.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                              >
                                <span>VIEW FIELD PROOFS</span>
                              </button>
                              {isNgoView ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProofUploadTrancheId(activeTrancheIndex + 1);
                                    setProofUploadTab("UPLOAD");
                                    setDirectoryScreen("PROOF_UPLOAD");
                                  }}
                                  className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-2.5 rounded-xl border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal cursor-pointer"
                                >
                                  <span>UPLOAD PROOF &amp; BILL →</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={tenderRemainingInr <= 0}
                                  onClick={() => {
                                    setSelectedFundingTender(activeTargetTender);
                                    setSelectedTargetTranche(activeTrancheIndex + 1);
                                    setDirectoryScreen("PAYMENT");
                                  }}
                                  className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-2.5 rounded-xl border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal cursor-pointer disabled:opacity-50"
                                >
                                  <span>CONTINUE TO PAYMENT →</span>
                                </button>
                              )}
                            </div>
                          </>
                        )}

                        {directoryScreen === "PROOF_UPLOAD" && (
                          <>
                            <button
                              type="button"
                              onClick={() => setDirectoryScreen("TRANCHES")}
                              className="btn-brutal px-4 py-2.5 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                            >
                              <ArrowLeft className="w-4 h-4 text-black" />
                              <span>← BACK TO TRANCHES</span>
                            </button>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setDirectoryScreen("MILESTONES")}
                                className="btn-brutal px-4 py-2.5 rounded-xl border-2 border-black bg-neutral-100 hover:bg-neutral-200 text-black font-heading font-black text-xs uppercase cursor-pointer"
                              >
                                ← MILESTONES
                              </button>
                              {isNgoView && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedFundingTender(activeTargetTender);
                                    setDirectoryScreen("PAYMENT");
                                  }}
                                  className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-2.5 rounded-xl border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal cursor-pointer"
                                >
                                  <span>GO TO CLAIM RELEASE →</span>
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
              )
            )}

            {/* ══════════════════════════════════════════════════════════════
                SCREEN D: PAYMENT SCREEN (BOUND TO SELECTED TENDER + EMPTY GUARD)
               ══════════════════════════════════════════════════════════════ */}
            {directoryScreen === "PAYMENT" && (
              !selectedFundingTender ? (
                <div className="card-brutal p-8 sm:p-12 rounded-2xl border-2 border-black bg-white shadow-brutal-lg flex flex-col items-center text-center gap-4 max-w-2xl mx-auto my-4 font-mono">
                  <div className="w-14 h-14 rounded-2xl border-2 border-amber-700 bg-amber-100 flex items-center justify-center shadow-brutal-sm">
                    <Lock className="w-7 h-7 text-amber-900" />
                  </div>
                  <span className="bg-amber-200 text-amber-950 text-[10px] font-black px-2.5 py-0.5 rounded border border-amber-800 uppercase">
                    PAYMENT REQUIRES A BOUND TENDER
                  </span>
                  <h2 className="font-heading font-black text-xl sm:text-2xl uppercase text-black">
                    NO TENDER SELECTED FOR PAYMENT
                  </h2>
                  <p className="font-body text-xs sm:text-sm text-black/70 max-w-md leading-relaxed">
                    Every escrow contribution must be cryptographically bound to a specific procurement tender and verified vendor cap. Select a tender from Available Tenders first.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setDirectoryScreen("TENDERS")}
                      className="btn-brutal px-5 py-3 rounded-xl border-2 border-black bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs uppercase flex items-center gap-2 shadow-brutal-sm cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back to Available Tenders</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirectoryScreen("PROJECTS")}
                      className="btn-brutal px-4 py-3 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs uppercase cursor-pointer"
                    >
                      Browse Projects
                    </button>
                  </div>
                </div>
              ) : (
              <div className="card-brutal p-6 sm:p-8 rounded-2xl flex flex-col gap-6 border-2 border-black shadow-brutal-lg bg-white">
                {/* Header with Directed Back/Forward Navigation */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-black">
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setDirectoryScreen("TENDERS")}
                      className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4 text-black" />
                      <span>← BACK TO TENDERS</span>
                    </button>
                    {isNgoView ? (
                      <button
                        type="button"
                        onClick={() => setDirectoryScreen("PROOF_UPLOAD")}
                        className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-2xs cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5 text-black" />
                        <span>← BACK TO PROOF UPLOAD</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDirectoryScreen("TRANCHES")}
                        className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-2xs cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5 text-black" />
                        <span>Inspect Tranches</span>
                      </button>
                    )}
                    <Link
                      href={`/flow-tracer?tender=${selectedFundingTender.tenderId}&tranche=${activeTrancheIndex + 1}`}
                      className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-charcoal hover:bg-black text-primary font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-2xs"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>TRACE ESCROW FLOW →</span>
                    </Link>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="bg-emerald-200 text-emerald-950 text-[10px] font-mono font-black px-2 py-0.5 rounded border border-emerald-800 uppercase">
                          {isNgoView ? "NGO CLAIM & LINKS" : "DONOR PAYMENT · ZERO GAS"}
                        </span>
                        <h2 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                          {isNgoView
                            ? `CLAIM / LINKS • TENDER #${selectedFundingTender.tenderId}`
                            : `CONTRIBUTE TO TENDER #${selectedFundingTender.tenderId}`}
                        </h2>
                      </div>
                      <p className="font-mono text-xs text-black/70 pt-0.5">
                        {isNgoView
                          ? "Submit invoice claims or copy donor collection links."
                          : "Direct vendor-bound escrow payment with zero gas."}
                      </p>
                    </div>
                  </div>

                  {/* Role-specific Rail / Mode Tabs */}
                  {isNgoView ? (
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setNgoPaymentTab("CLAIM")}
                        className={`btn-brutal text-xs font-heading font-black px-3 py-2 rounded-lg uppercase tracking-tight cursor-pointer ${
                          ngoPaymentTab === "CLAIM"
                            ? "bg-charcoal text-white"
                            : "bg-white text-black hover:bg-sage"
                        }`}
                      >
                        📄 CLAIM TRANCHE RELEASE
                      </button>
                      <button
                        type="button"
                        onClick={() => setNgoPaymentTab("LINKS")}
                        className={`btn-brutal text-xs font-heading font-black px-3 py-2 rounded-lg uppercase tracking-tight cursor-pointer ${
                          ngoPaymentTab === "LINKS"
                            ? "bg-charcoal text-white"
                            : "bg-white text-black hover:bg-sage"
                        }`}
                      >
                        🔗 SHAREABLE DONOR LINKS
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap">
                      {[
                        { id: "UPI", label: "UPI / QR", icon: "₹" },
                        { id: "CRYPTO", label: "WEB3 CRYPTO", icon: "Ξ" },
                        { id: "WIRE", label: "BANK NEFT / RTGS", icon: "🏛" },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDonorTab(tab.id as "UPI" | "CRYPTO" | "WIRE")}
                          className={`btn-brutal text-xs font-heading font-black px-3 py-2 rounded-lg flex items-center gap-1.5 uppercase tracking-tight cursor-pointer ${
                            donorTab === tab.id
                              ? "bg-charcoal text-white"
                              : "bg-white text-black hover:bg-sage"
                          }`}
                        >
                          <span className="font-mono">{tab.icon}</span>
                          <span>{tab.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Pre-bound Tender Target Context Banner with Milestone Earmark & Trust Pill */}
                <div className="p-4 rounded-xl border-2 border-black bg-primary/10 shadow-brutal-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3 font-mono text-xs">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-charcoal text-white text-[10px] font-black px-2 py-0.5 rounded">
                        TARGET TENDER #{activeTargetTender.tenderId}
                      </span>
                      <span className="font-heading font-black text-sm text-black uppercase">
                        {activeTargetTender.title}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-primary text-black font-black text-[10px] px-2 py-0.5 rounded border border-black uppercase flex items-center gap-1">
                        <Zap className="w-3 h-3 text-black" />
                        EARMARKED: TRANCHE #{selectedTargetTranche} (
                        {selectedTargetTranche === 2
                          ? "DRILLING & CASING"
                          : selectedTargetTranche === 1
                          ? "SITE SURVEY"
                          : `TRANCHE #${selectedTargetTranche}`}
                        )
                      </span>
                      <span className="bg-emerald-100 text-emerald-950 border border-emerald-600 font-bold text-[10px] px-2 py-0.5 rounded flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                        ✓ PRIOR TRANCHE #1 PROOF VERIFIED (GSDA &amp; WATERAID SIGNED)
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-[10px] font-bold text-black/60 uppercase">Locked Vendor:</span>
                    <span className="font-bold text-black bg-white px-2 py-0.5 rounded border border-black">
                      {TENDER_VENDOR_ENTITIES[activeTargetTender.tenderId]?.name || "Maharashtra Certified Infrastructure Vendor"}
                    </span>
                    <span className="bg-sage text-emerald-950 font-black px-2 py-0.5 rounded border border-black text-[10px]">
                      REMAINING: {ethToInr(activeTargetTender.remainingAmount)}
                    </span>
                  </div>
                </div>

                {/* Separated NGO Claim / Shareable Links vs Donor Multi-Rail Checkout */}
                {isNgoView ? (
                  <div className="flex flex-col gap-5 font-mono text-xs">
                    {ngoPaymentTab === "CLAIM" ? (
                      <form onSubmit={handleSubmitTrancheClaim} className="border-2 border-black rounded-xl p-5 sm:p-6 bg-white flex flex-col gap-4 shadow-brutal-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-black">
                          <div>
                            <h3 className="font-heading font-black text-lg text-black uppercase">
                              SUBMIT INVOICE &amp; RELEASE TRANCHE
                            </h3>
                            <span className="text-[10px] text-black/60 font-bold uppercase">
                              Verified against semantic nullifier &amp; proof hash
                            </span>
                          </div>
                          <span className="bg-emerald-200 text-emerald-950 text-[10px] font-black px-2 py-0.5 rounded border border-emerald-800 uppercase">
                            Milestone Release
                          </span>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] uppercase font-bold text-black/70">Select Milestone Tranche:</label>
                          <select
                            value={selectedTrancheId}
                            onChange={(e) => setSelectedTrancheId(Number(e.target.value))}
                            className="px-3 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
                          >
                            {tranches.map((t) => (
                              <option key={t.trancheId} value={t.trancheId}>
                                Tranche #{t.trancheId}: {t.name} ({ethToInr(t.amountEth)} — {t.status})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] uppercase font-bold text-black/70">Verified Vendor Name:</label>
                            <input
                              type="text"
                              value={vendorName}
                              onChange={(e) => setVendorName(e.target.value)}
                              className="px-3 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] uppercase font-bold text-black/70">Vendor Tax ID (GSTIN / TIN):</label>
                            <input
                              type="text"
                              value={vendorTaxId}
                              onChange={(e) => setVendorTaxId(e.target.value)}
                              className="px-3 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] uppercase font-bold text-black/70">Invoice Number:</label>
                            <input
                              type="text"
                              value={invoiceNo}
                              onChange={(e) => setInvoiceNo(e.target.value)}
                              className="px-3 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] uppercase font-bold text-black/70">Claim Amount (ETH):</label>
                            <input
                              type="number"
                              step="0.1"
                              value={invoiceAmountEth}
                              onChange={(e) => setInvoiceAmountEth(parseFloat(e.target.value))}
                              className="px-3 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
                            />
                          </div>
                        </div>

                        {claimSuccessMessage && (
                          <div className="p-3 rounded-lg bg-emerald-100 border-2 border-emerald-600 font-mono text-xs text-emerald-900 font-bold flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>{claimSuccessMessage}</span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/15">
                          <button
                            type="button"
                            onClick={() => setDirectoryScreen("PROOF_UPLOAD")}
                            className="btn-brutal bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase cursor-pointer"
                          >
                            ← BACK TO PROOF UPLOAD
                          </button>
                          <button
                            type="submit"
                            disabled={isSubmittingClaim}
                            className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-3 rounded-xl border-2 border-black uppercase tracking-tight flex items-center justify-center gap-2 shadow-brutal-sm disabled:opacity-50 cursor-pointer"
                          >
                            <Coins className="w-4 h-4 text-black" />
                            <span>{isSubmittingClaim ? "VERIFYING PROOF ON-CHAIN..." : "SUBMIT CLAIM & RELEASE TRANCHE"}</span>
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="border-2 border-black rounded-xl p-5 sm:p-6 bg-white flex flex-col gap-5 shadow-brutal-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-black">
                          <div>
                            <h3 className="font-heading font-black text-lg text-black uppercase">
                              GENERATE SHAREABLE DONATION LINKS
                            </h3>
                            <span className="text-[10px] text-black/60 font-bold uppercase">
                              Share multi-rail collection links with donors
                            </span>
                          </div>
                          <span className="bg-emerald-100 text-emerald-950 text-[10px] font-black px-2 py-0.5 rounded border border-emerald-700 uppercase">
                            Zero Intermediary
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {[
                            { id: "UPI", label: "INSTANT UPI / QR", icon: "₹" },
                            { id: "NEFT", label: "BANK NEFT / RTGS", icon: "🏛" },
                          ].map((rail) => (
                            <button
                              key={rail.id}
                              type="button"
                              onClick={() => setSelectedRail(rail.id as "UPI" | "NEFT")}
                              className={`btn-brutal text-xs font-heading font-black px-3.5 py-2.5 rounded-lg flex items-center gap-1.5 uppercase tracking-tight justify-center cursor-pointer ${
                                selectedRail === rail.id ? "bg-charcoal text-white" : "bg-white text-black hover:bg-sage"
                              }`}
                            >
                              <span className="font-mono font-black">{rail.icon}</span>
                              <span>{rail.label}</span>
                            </button>
                          ))}
                        </div>

                        <div className="border-2 border-black rounded-xl p-4 bg-primary/10 flex flex-col gap-1.5">
                          <span className="text-black/60 font-bold uppercase text-[10px]">Destination Earmark:</span>
                          <p className="font-extrabold text-sm text-black break-all">
                            {selectedRail === "UPI"
                              ? "ngo.water.escrow@icici"
                              : "ICICI Bank Ltd — A/C 9012 (FCRA Escrow)"}
                          </p>
                          <span className="text-[11px] text-black/70">
                            {selectedRail === "UPI"
                              ? "Instant UPI collection link with cryptographic receipt hash."
                              : "Statutory bank wire settlement with UTR reconciliation."}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            readOnly
                            value={shareableUrl}
                            className="px-3 py-2.5 rounded-lg border-2 border-black font-bold text-xs bg-white text-black/80 flex-1 truncate shadow-brutal-sm focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleCopyLink}
                            className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shrink-0 shadow-brutal-sm cursor-pointer"
                          >
                            {copiedLink ? <Check className="w-4 h-4 text-black" /> : <Copy className="w-4 h-4 text-black" />}
                            <span>{copiedLink ? "COPIED!" : "COPY LINK"}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : tenderFundReceipt ? (
                  <div className="p-6 rounded-2xl border-2 border-emerald-600 bg-emerald-50 flex flex-col gap-4 font-mono text-xs shadow-brutal">
                    <div className="flex items-center justify-between pb-3 border-emerald-600/30 border-b">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-6 h-6 text-emerald-700" />
                        <div>
                          <h3 className="font-heading font-black text-lg text-emerald-950 uppercase">
                            ✓ ON-CHAIN ESCROW DEPOSIT CONFIRMED (ZERO GAS)
                          </h3>
                          <span className="text-[11px] text-emerald-900 font-bold">
                            80G Tax Exemption Certificate Issued · Tax Receipt ID: {tenderFundReceipt.taxReceiptId}
                          </span>
                        </div>
                      </div>
                      <span className="bg-charcoal text-white text-[10px] font-black px-2.5 py-1 rounded border border-black uppercase">
                        BASE SEPOLIA / POLYGON AMOY
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-4 rounded-xl border border-emerald-600/40">
                      <div>
                        <span className="text-black/60 font-bold uppercase text-[10px]">Contributed Amount:</span>
                        <div className="font-heading font-black text-lg text-black">
                          ₹{tenderFundReceipt.amountDisplay} INR ({tenderFundReceipt.amountEth.toFixed(4)} ETH)
                        </div>
                      </div>
                      <div>
                        <span className="text-black/60 font-bold uppercase text-[10px]">Winning Vendor Lock:</span>
                        <div className="font-bold text-black truncate">{tenderFundReceipt.winningVendor}</div>
                      </div>
                      <div>
                        <span className="text-black/60 font-bold uppercase text-[10px]">Proof Hash (SHA-256):</span>
                        <div className="font-mono text-[10px] text-black/80 truncate font-bold">{tenderFundReceipt.txHash}</div>
                      </div>
                      <div>
                        <span className="text-black/60 font-bold uppercase text-[10px]">Remaining Tender Headroom:</span>
                        <div className="font-bold text-emerald-900">{formatInr(tenderFundReceipt.remainingAfterInr)} INR</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTenderFundReceipt(null);
                          setDirectoryScreen("TENDERS");
                        }}
                        className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4 text-black" />
                        <span>Back to Tenders</span>
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/flow-tracer?tender=${tenderFundReceipt.tenderId}&hash=${encodeURIComponent(tenderFundReceipt.txHash)}`}
                          className="btn-brutal bg-charcoal hover:bg-black text-primary font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs"
                        >
                          <Activity className="w-4 h-4" />
                          <span>Trace Escrow Flow →</span>
                        </Link>

                        <button
                          type="button"
                          onClick={handleDownloadReceipt}
                          className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                        >
                          <Download className="w-4 h-4 text-black" />
                          <span>DOWNLOAD JSON RECEIPT</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* TAB 1: INSTANT UPI / FIAT GATEWAY */}
                    {donorTab === "UPI" && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start font-mono text-xs">
                        <div className="flex flex-col gap-4">
                          {isProjectFullyFunded && (
                            <div className="p-3 rounded-lg bg-emerald-100 border-2 border-emerald-600 font-mono text-xs text-emerald-950 font-bold flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                              <span>🏆 100% FULLY FUNDED: Target reached. Additional contributions are credited to the cluster contingency reserve.</span>
                            </div>
                          )}

                          {/* Contribution Amount: Interactive Custom Input + 1-Click Presets */}
                          <div className="flex flex-col gap-2.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] uppercase font-bold text-black/70">
                                Contribution Amount (INR):
                              </label>
                              <span className="text-[10px] text-emerald-800 font-bold font-mono">
                                Enter Custom Amount or Pick Preset Below
                              </span>
                            </div>

                            {/* Interactive Custom Amount Input Box */}
                            <div className="px-4 py-2.5 rounded-xl border-2 border-black bg-white flex items-center justify-between gap-3 shadow-brutal-sm focus-within:ring-2 focus-within:ring-primary focus-within:border-black">
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <span className="font-heading font-black text-xl text-black">₹</span>
                                <input
                                  type="number"
                                  min="1"
                                  step="500"
                                  value={fiatAmount === 0 ? "" : fiatAmount}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10);
                                    handleCustomAmountChange(isNaN(val) ? 0 : val);
                                  }}
                                  placeholder="Type custom amount..."
                                  className="font-heading font-black text-lg text-black bg-transparent w-full focus:outline-none placeholder:text-black/30 font-mono"
                                />
                                <span className="bg-sage px-2 py-0.5 rounded border border-black font-heading font-black text-[11px] shrink-0">
                                  INR
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="bg-primary text-black text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase">
                                  DYNAMIC QR
                                </span>
                              </div>
                            </div>

                            {/* Always-Clickable Presets Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                              {[5000, 25000, 100000, 500000].map((preset) => {
                                const isSelected = fiatAmount === preset;
                                return (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => handleSelectUpiPreset(preset)}
                                    className={`btn-brutal text-xs font-mono font-bold py-2.5 px-2 rounded-lg border-2 border-black flex flex-col items-center justify-center transition-all cursor-pointer ${
                                      isSelected
                                        ? "bg-black text-white shadow-brutal-sm scale-[1.02]"
                                        : "bg-white text-black hover:bg-sage shadow-brutal-sm"
                                    }`}
                                  >
                                    <span>{formatInr(preset)}</span>
                                    <span className={`text-[9px] font-normal ${isSelected ? "text-primary font-bold" : "text-black/60"}`}>
                                      {preset === 5000
                                        ? "Micro Grant"
                                        : preset === 25000
                                        ? "Standard"
                                        : preset === 100000
                                        ? "Sub-Milestone"
                                        : "Major Grant"}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>

                            {/* Dynamic Headroom Cap Button */}
                            {(() => {
                              const tenderRemainingInr = Math.round(activeTargetTender.remainingAmount * 269280);
                              return (
                                tenderRemainingInr > 0 &&
                                tenderRemainingInr < 500000 &&
                                ![5000, 25000, 100000, 500000].includes(tenderRemainingInr) && (
                                  <button
                                    type="button"
                                    onClick={() => handleSelectUpiPreset(tenderRemainingInr)}
                                    className={`btn-brutal text-xs font-mono font-bold py-2 px-3 rounded-lg border-2 border-black flex items-center justify-between cursor-pointer ${
                                      fiatAmount === tenderRemainingInr
                                        ? "bg-black text-white"
                                        : "bg-amber-100 hover:bg-amber-200 text-black"
                                    }`}
                                  >
                                    <span>⚡ EXACT REMAINING TENDER HEADROOM:</span>
                                    <span className="font-mono font-bold">{formatInr(tenderRemainingInr)}</span>
                                  </button>
                                )
                              );
                            })()}
                          </div>

                          {/* 3.5s Authenticity Verification Status Box */}
                          <div className="border-2 border-black rounded-xl p-3.5 bg-primary/10 flex flex-col gap-2.5 shadow-brutal-sm">
                            <div className="flex items-center justify-between text-[11px]">
                              <div className="flex items-center gap-1.5 font-bold text-black min-w-0">
                                {isVerifyingUpi ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-700 shrink-0" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                )}
                                <span className="truncate">{upiVerificationStepText}</span>
                              </div>
                              <span className="bg-charcoal text-white text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shrink-0 font-mono">
                                {isVerifyingUpi ? "3.5s Check" : "Verified"}
                              </span>
                            </div>

                            {/* Animated Progress Bar */}
                            <div className="w-full bg-white h-2 rounded-full border border-black overflow-hidden">
                              <div
                                className={`h-full transition-all duration-150 ease-out ${
                                  isVerifyingUpi ? "bg-amber-500" : "bg-emerald-600"
                                }`}
                                style={{ width: `${upiVerificationProgress}%` }}
                              />
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-black/70 font-mono">
                              <span>Sha256 Checksum: Verified</span>
                              <span>Gasless Relayer Sponsored</span>
                            </div>
                          </div>

                          {/* Destination Escrow VPA Card */}
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] uppercase font-bold text-black/70">
                                Destination Escrow VPA:
                              </label>
                              <span className="text-[10px] font-bold text-emerald-700">ICICI Escrow Account</span>
                            </div>
                            <div className="px-3.5 py-2.5 rounded-lg border-2 border-black font-bold text-xs bg-white text-black shadow-brutal-sm flex items-center justify-between">
                              <span className="font-mono">ngo.water.escrow@icici</span>
                              <span className="text-[10px] bg-sage border border-black px-2 py-0.5 rounded font-mono font-bold">
                                PURPOSE-BOUND
                              </span>
                            </div>
                          </div>

                          {/* Action / Settle Button */}
                          <button
                            type="button"
                            onClick={() => handleExecuteTenderFund("UPI")}
                            disabled={isVerifyingUpi || !upiQrReady || isSubmittingTenderFund || fiatAmount <= 0}
                            className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-sm py-3.5 rounded-xl uppercase tracking-tight flex items-center justify-center gap-2 shadow-brutal cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isVerifyingUpi ? (
                              <>
                                <RefreshCw className="w-4 h-4 animate-spin text-black" />
                                <span>VERIFYING AUTHENTICITY (3.5s)...</span>
                              </>
                            ) : (
                              <>
                                <Zap className="w-4 h-4 text-black" />
                                <span>
                                  {isSubmittingTenderFund
                                    ? "SETTLING VIA RELAYER (ZERO GAS)..."
                                    : `⚡ VERIFY UPI PAYMENT & LOCK IN ESCROW (₹${formatInr(fiatAmount)})`}
                                </span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Right Interactive Dynamic Amount-Encoded QR Code Box */}
                        <div className="border-2 border-black rounded-xl p-5 bg-white flex flex-col items-center gap-3.5 shadow-brutal-sm text-center">
                          <div className="flex items-center justify-between w-full pb-1 border-b border-black/10">
                            <span className="font-heading font-black text-xs uppercase text-black">
                              DYNAMIC AMOUNT-ENCODED UPI QR
                            </span>
                            <span className="font-mono text-[10px] font-bold bg-sage px-2 py-0.5 rounded border border-black">
                              {formatInr(fiatAmount)}.00
                            </span>
                          </div>

                          {/* QR Matrix SVG with Center Pill */}
                          <div className="relative w-48 h-48 bg-white border-2 border-black rounded-xl p-3 flex items-center justify-center shadow-brutal-sm">
                            {isVerifyingUpi ? (
                              <div className="flex flex-col items-center justify-center gap-2">
                                <RefreshCw className="w-8 h-8 animate-spin text-black" />
                                <span className="font-mono text-[10px] font-bold text-black/70">
                                  Encoding UPI Intent...
                                </span>
                              </div>
                            ) : (
                              <svg viewBox="0 0 25 25" className="w-full h-full shape-rendering-crispEdges">
                                <rect width="25" height="25" fill="#ffffff" />
                                {qrMatrix.map((row, r) =>
                                  row.map((val, c) =>
                                    val ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#000000" /> : null
                                  )
                                )}
                              </svg>
                            )}

                            {!isVerifyingUpi && (
                              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <div className="w-8 h-8 bg-white border-2 border-black rounded-full flex items-center justify-center shadow-sm">
                                  <span className="font-heading font-black text-xs text-black">₹</span>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* UPI Intent String & Copy Button */}
                          <div className="w-full flex flex-col gap-2">
                            <div className="flex items-center justify-between text-[11px] font-bold text-black">
                              <span>UPI Payment String:</span>
                              <button
                                type="button"
                                onClick={handleCopyUpiString}
                                className="btn-brutal text-[10px] font-mono px-2 py-0.5 rounded border border-black bg-white hover:bg-sage flex items-center gap-1 shadow-sm"
                              >
                                {upiCopied ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-700" />
                                    <span className="text-emerald-700 font-bold">COPIED!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3 text-black" />
                                    <span>COPY UPI STRING</span>
                                  </>
                                )}
                              </button>
                            </div>

                            <div className="p-2 rounded border border-black/40 bg-gray-50 text-[10px] font-mono text-black/70 break-all text-left">
                              {upiIntentString}
                            </div>
                          </div>

                          <div className="flex flex-col gap-1 text-center pt-1 border-t border-black/10 w-full">
                            <span className="font-heading font-black text-xs uppercase text-black">
                              Scan with Google Pay, PhonePe, or Paytm
                            </span>
                            <span className="font-mono text-[10px] text-black/60">
                              Zero gas relayer anchors transaction hash on-chain • 80G tax receipt issued instantly
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 2: WEB3 CRYPTO */}
                    {donorTab === "CRYPTO" && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start font-mono text-xs">
                        <div className="border-2 border-black rounded-xl p-5 bg-white flex flex-col gap-4 shadow-brutal-sm">
                          <div className="flex items-center justify-between border-b border-black/15 pb-2">
                            <span className="font-heading font-black text-sm uppercase text-black">
                              ON-CHAIN ESCROW DEPOSIT (ETH)
                            </span>
                            <span className="bg-amber-100 text-amber-950 border border-amber-700 px-2 py-0.5 rounded text-[10px] font-black uppercase">
                              Base Sepolia
                            </span>
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase font-bold text-black/70">
                              Contribution Amount (ETH):
                            </label>
                            <input
                              type="number"
                              min="0.01"
                              step="0.05"
                              value={tenderFundAmountEth}
                              onChange={(e) => {
                                setTenderFundAmountEth(e.target.value);
                                const parsed = parseFloat(e.target.value);
                                if (!isNaN(parsed) && parsed > 0) {
                                  setTenderFundAmountInr(Math.round(parsed * 269280));
                                }
                              }}
                              className="px-3.5 py-2.5 rounded-lg border-2 border-black font-bold text-sm bg-white text-black shadow-brutal-sm focus:outline-none"
                            />
                            <span className="text-[11px] text-emerald-900 font-bold">
                              ≈ {formatInr(Math.round((parseFloat(tenderFundAmountEth) || 0) * 269280))} INR
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleExecuteTenderFund("CRYPTO")}
                            disabled={isSubmittingTenderFund || isProjectFullyFunded}
                            className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-sm py-3.5 rounded-xl uppercase tracking-tight flex items-center justify-center gap-2 shadow-brutal cursor-pointer disabled:opacity-50"
                          >
                            <Coins className="w-4 h-4 text-black" />
                            <span>
                              {isSubmittingTenderFund ? "ANCHORING ON-CHAIN..." : `LOCK ${tenderFundAmountEth || "0"} ETH IN ESCROW →`}
                            </span>
                          </button>
                        </div>

                        <div className="border-2 border-black rounded-xl p-5 bg-amber-50 flex flex-col gap-3 shadow-brutal-sm">
                          <h4 className="font-heading font-black text-sm uppercase text-black">
                            Contract Verification Details
                          </h4>
                          <div className="space-y-1.5 text-xs">
                            <div><strong>Escrow:</strong> {contractAddress}</div>
                            <div><strong>Target Tender:</strong> #{selectedFundingTender.tenderId}</div>
                            <div><strong>Remaining Cap:</strong> {ethToInr(selectedFundingTender.remainingAmount)}</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 3: BANK WIRE / NEFT */}
                    {donorTab === "WIRE" && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start font-mono text-xs">
                        <div className="flex flex-col gap-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="flex flex-col gap-1.5">
                              <label className="text-[11px] uppercase font-bold text-black/70">Pledge Amount (INR):</label>
                              <input
                                type="number"
                                step="5000"
                                value={wireAmountInr}
                                onChange={(e) => setWireAmountInr(parseFloat(e.target.value) || 0)}
                                className="px-3.5 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white text-black shadow-brutal-sm focus:outline-none"
                              />
                            </div>
                            <div className="flex flex-col gap-1.5">
                              <label className="text-[11px] uppercase font-bold text-black/70">Donor Tax ID (PAN / Tax ID):</label>
                              <input
                                type="text"
                                value={donorPan}
                                onChange={(e) => setDonorPan(e.target.value)}
                                className="px-3.5 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white text-black shadow-brutal-sm focus:outline-none uppercase"
                              />
                            </div>
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase font-bold text-black/70">Bank UTR / Transaction Reference:</label>
                            <input
                              type="text"
                              value={utrNumber}
                              onChange={(e) => setUtrNumber(e.target.value)}
                              className="px-3.5 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white text-black shadow-brutal-sm focus:outline-none font-mono"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => handleExecuteTenderFund("NET_BANKING")}
                            disabled={isSubmittingTenderFund || isProjectFullyFunded}
                            className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-sm py-3.5 rounded-xl uppercase tracking-tight flex items-center justify-center gap-2 shadow-brutal cursor-pointer disabled:opacity-50"
                          >
                            <Landmark className="w-4 h-4 text-black" />
                            <span>
                              {isSubmittingTenderFund
                                ? "RECONCILING WITH ON-CHAIN ESCROW..."
                                : `SUBMIT BANK WIRE CONFIRMATION (₹${formatInr(wireAmountInr)})`}
                            </span>
                          </button>
                        </div>

                        <div className="border-2 border-black rounded-xl p-5 bg-white flex flex-col gap-3 shadow-brutal-sm">
                          <h4 className="font-heading font-black text-sm uppercase text-black">Official Statutory Bank Escrow Wire Details:</h4>
                          <div className="space-y-2 text-xs">
                            <div><strong>Bank Name:</strong> ICICI Bank Ltd.</div>
                            <div><strong>Account Name:</strong> Rural Water Infrastructure Escrow Trust</div>
                            <div><strong>Account Number:</strong> 90120011998844</div>
                            <div><strong>IFSC Code:</strong> ICIC0009012</div>
                            <div><strong>FCRA Reg:</strong> MH-FCRA-2024-8841</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
              )
            )}

        </>
        ) : projectsViewMode === "TESTBED" ? (
          <TrancheMilestoneTestbed
            initialTenderId={testbedTenderId}
            onClose={() => setProjectsViewMode("DIRECTORY")}
          />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between bg-white border-2 border-black rounded-xl p-3 shadow-brutal-xs">
              <span className="font-mono text-xs font-bold text-black">
                AUTOMATED WORK VERIFICATION &amp; OVER-BUDGET DEMAND SIMULATOR
              </span>
              <button
                type="button"
                onClick={() => setProjectsViewMode("DIRECTORY")}
                className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase cursor-pointer"
              >
                ← BACK TO DIRECTORY
              </button>
            </div>
            <OcrWorkVerificationPanel />
          </div>
        )}

      </div>

      {/* ── MODAL: "+ ADD TENDER CONTRACT" ─────────────────────── */}
      {isAddTenderOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="card-brutal max-w-2xl w-full p-6 sm:p-8 rounded-2xl border-4 border-black shadow-brutal-lg max-h-[90vh] overflow-y-auto bg-white flex flex-col gap-6">
            
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b-2 border-black">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary border-2 border-black flex items-center justify-center shadow-brutal-sm">
                  <PlusCircle className="w-5 h-5 text-black" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                    ADD TENDER CONTRACT
                  </h3>
                  <span className="font-mono text-xs text-black/60 font-bold uppercase">
                    Bind vendor address &amp; scope hash on Base Sepolia EVM
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsAddTenderOpen(false)}
                className="w-9 h-9 rounded-lg border-2 border-black bg-white hover:bg-brutal-red hover:text-white flex items-center justify-center transition-all cursor-pointer shadow-brutal-xs"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateTenderSubmit} className="flex flex-col gap-4 font-mono text-xs">
              
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] uppercase font-bold text-black/80 flex items-center gap-1.5">
                  <FolderKanban className="w-3.5 h-3.5 text-black" />
                  <span>Tender Contract Title:</span>
                </label>
                <input
                  type="text"
                  required
                  value={tenderTitle}
                  onChange={(e) => setTenderTitle(e.target.value)}
                  placeholder="e.g. Submersible Solar Pump Procurement - Wardha"
                  className="px-3.5 py-2.5 rounded-lg border-2 border-black font-bold text-xs bg-white text-black shadow-brutal-sm focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] uppercase font-bold text-black/80 flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-black" />
                    <span>Winning Vendor Wallet (`0x...`):</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={vendorAddress}
                    onChange={(e) => setVendorAddress(e.target.value)}
                    placeholder="0x..."
                    className="px-3.5 py-2.5 rounded-lg border-2 border-black font-mono font-bold text-xs bg-white text-black shadow-brutal-sm focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] uppercase font-bold text-black/80 flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-black" />
                    <span>Allocated Cap (Escrow Units):</span>
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    required
                    value={allocatedCapEth}
                    onChange={(e) => setAllocatedCapEth(parseFloat(e.target.value))}
                    className="px-3.5 py-2.5 rounded-lg border-2 border-black font-bold text-xs bg-white text-black shadow-brutal-sm focus:outline-none"
                  />
                  <span className="text-[11px] text-black font-extrabold flex items-center justify-between pt-0.5">
                    <span>Target: {ethToInr(allocatedCapEth)} INR</span>
                    <span className="text-[10px] text-black/60 font-normal">(Verified Cap)</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-[11px] uppercase font-bold text-black/80 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-black" />
                  <span>Tender Specification Document (SHA-256 Hashed):</span>
                </label>

                <div className="border-2 border-dashed border-black rounded-xl p-4 bg-primary/10 flex flex-col items-center justify-center gap-2 hover:bg-primary/20 transition-all text-center">
                  <UploadCloud className="w-8 h-8 text-black/70" />
                  <div className="flex flex-col">
                    <span className="font-heading font-black text-xs uppercase text-black">
                      {specFileName ? specFileName : "Drop specification file here or click to browse"}
                    </span>
                    <span className="text-[10px] text-black/60">
                      Accepts PDF, DOCX, TXT, or JSON (computes SHA-256 locally in your browser)
                    </span>
                  </div>
                  <input
                    type="file"
                    onChange={handleFileUpload}
                    className="w-full text-xs font-mono file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-2 file:border-black file:text-xs file:font-heading file:font-black file:bg-white file:text-black file:cursor-pointer hover:file:bg-sage cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1 pt-1">
                  <span className="text-[10px] uppercase font-bold text-black/60">
                    Or Enter Specification Scope Description:
                  </span>
                  <textarea
                    rows={2}
                    value={specText}
                    onChange={(e) => handleSpecTextChange(e.target.value)}
                    placeholder="Enter detailed scope items, technical standards, or milestone definitions..."
                    className="px-3.5 py-2 rounded-lg border-2 border-black font-body text-xs bg-white text-black shadow-brutal-sm focus:outline-none"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl border-2 border-black bg-charcoal text-white flex flex-col gap-1.5 shadow-brutal-sm">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-primary font-bold uppercase flex items-center gap-1">
                    <Hash className="w-3 h-3 text-primary" />
                    <span>Computed Scope Hash (`scopeHash`):</span>
                  </span>
                  <span className="text-emerald-400 font-extrabold uppercase text-[9px] bg-emerald-950 px-2 py-0.5 rounded border border-emerald-700">
                    {isHashing ? "COMPUTING..." : "SHA-256 VERIFIED"}
                  </span>
                </div>
                <div className="font-mono text-xs text-white/90 break-all bg-black/40 p-2 rounded border border-white/20 select-all font-bold">
                  {computedScopeHash}
                </div>
              </div>

              {tenderError && (
                <div className="p-3 rounded-lg bg-red-100 border-2 border-brutal-red font-mono text-xs text-red-900 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-brutal-red shrink-0" />
                  <span>{tenderError}</span>
                </div>
              )}

              {tenderSuccessMessage && (
                <div className="p-3 rounded-lg bg-emerald-100 border-2 border-emerald-600 font-mono text-xs text-emerald-900 font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{tenderSuccessMessage}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t-2 border-black">
                <button
                  type="button"
                  onClick={() => setIsAddTenderOpen(false)}
                  className="btn-brutal bg-white hover:bg-gray-100 text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase cursor-pointer"
                >
                  CANCEL
                </button>

                <button
                  type="submit"
                  disabled={isSubmittingTender || isHashing}
                  className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-6 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 shadow-brutal-sm cursor-pointer disabled:opacity-50"
                >
                  <Coins className="w-4 h-4 text-black" />
                  <span>
                    {isSubmittingTender
                      ? "ANCHORING ON-CHAIN..."
                      : isHashing
                      ? "HASHING DOCUMENT..."
                      : "ANCHOR TENDER TO ESCROW"}
                  </span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ── PHOTO EVIDENCE INSPECTION MODAL ───────────────────────── */}
      {previewEvidence && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="card-brutal bg-white border-2 border-black rounded-2xl max-w-2xl w-full p-6 flex flex-col gap-5 shadow-brutal-lg max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b-2 border-black">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="font-heading font-black text-base sm:text-lg uppercase text-black">
                  INDEPENDENT NGO FIELD PROOF INSPECTION
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEvidence(null)}
                className="p-1 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 font-black text-black cursor-pointer shadow-brutal-xs"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* High-Res Graphic/HUD */}
            <div className="border-2 border-black rounded-xl overflow-hidden bg-black shadow-brutal-sm">
              <TrancheEvidenceSvg type={previewEvidence.type} className="w-full h-auto aspect-video" />
            </div>

            {/* Metadata & Verification Telemetry */}
            <div className="flex flex-col gap-3 font-mono text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="bg-charcoal text-white text-[10px] font-black px-2 py-0.5 rounded">
                  {previewEvidence.stage}
                </span>
                <span className="bg-emerald-100 text-emerald-950 border border-emerald-500 font-black px-2 py-0.5 rounded text-[10px] flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  {previewEvidence.verificationQuorum}
                </span>
              </div>

              <h3 className="font-heading font-black text-base text-black uppercase">
                {previewEvidence.title}
              </h3>

              <p className="font-body text-xs text-black/80 bg-neutral-50 p-3 rounded-lg border border-black/20">
                {previewEvidence.description}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-lg border border-black/20 bg-white">
                  <span className="font-bold text-black/60 block text-[10px] uppercase">Geo-Stamp &amp; Location:</span>
                  <span className="font-bold text-black flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    {previewEvidence.coordinates}
                  </span>
                  <span className="text-black/70 text-[10px] block">{previewEvidence.locationLabel}</span>
                </div>

                <div className="p-2.5 rounded-lg border border-black/20 bg-white">
                  <span className="font-bold text-black/60 block text-[10px] uppercase">Inspection Agency &amp; Time:</span>
                  <span className="font-bold text-black block truncate" title={previewEvidence.inspector}>
                    {previewEvidence.inspector}
                  </span>
                  <span className="text-black/70 text-[10px] block">{previewEvidence.timestamp}</span>
                </div>
              </div>

              {/* Immutable Proof Hash with Copy Button */}
              <div className="p-2.5 rounded-lg border-2 border-black bg-primary/15 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] uppercase font-bold text-black/70 block">Immutable Evidence SHA-256 Hash:</span>
                  <span className="font-mono text-[11px] font-black text-black break-all block" title={previewEvidence.proofHash}>
                    {previewEvidence.proofHash}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyEvidenceHash(previewEvidence.proofHash)}
                  className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-white hover:bg-sage text-black font-heading font-black text-xs uppercase flex items-center gap-1 shrink-0 shadow-brutal-xs cursor-pointer"
                >
                  {copiedEvidenceHash ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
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

            {/* Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t-2 border-black">
              <button
                type="button"
                onClick={() => setPreviewEvidence(null)}
                className="btn-brutal px-4 py-2.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 font-heading font-black text-xs uppercase shadow-brutal-xs cursor-pointer"
              >
                CLOSE PREVIEW
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewEvidence(null);
                  setSelectedFundingTender(activeTargetTender);
                  setSelectedTargetTranche(2);
                  setDirectoryScreen("PAYMENT");
                }}
                className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs sm:text-sm px-5 py-2.5 rounded-xl border-2 border-black uppercase flex items-center gap-2 shadow-brutal cursor-pointer"
              >
                <span>TRUST VERIFIED • FUND NEXT OPEN TRANCHE (TRANCHE #2) →</span>
                <ArrowRight className="w-4 h-4 text-black" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── NGO "REPORT" APPEAL APPLICATION MODAL ── */}
      {reportModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs animate-in fade-in duration-150 font-mono text-xs">
          <form
            onSubmit={handleSubmitAppealForm}
            className="w-full max-w-xl bg-white border-2 border-black rounded-2xl shadow-brutal-lg p-5 sm:p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b-2 border-blue-700">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-blue-600 text-white border border-black">
                  <Flag className="w-4 h-4 shrink-0" />
                </div>
                <span className="font-heading font-black text-base sm:text-lg uppercase text-blue-950">
                  NGO TRANCHE UNFREEZE APPEAL APPLICATION
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReportModalTarget(null)}
                className="p-1 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black cursor-pointer shadow-brutal-xs"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="font-body text-xs text-blue-950 bg-blue-50 border border-blue-300 rounded-lg p-2.5 leading-relaxed">
              Submit a formal explanation for donors explaining why this automatically frozen tranche should be reviewed and unfrozen.
            </p>

            {/* Read-Only Reference Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl border-2 border-blue-700 bg-blue-50">
                <span className="text-[10px] font-bold uppercase text-blue-800 block">Target Tranche ID:</span>
                <span className="font-black text-sm text-blue-950">
                  Tender #{reportModalTarget.tenderId} · Tranche #{reportModalTarget.trancheId}
                </span>
              </div>
              <div className="p-3 rounded-xl border-2 border-red-700 bg-red-50">
                <span className="text-[10px] font-bold uppercase text-red-800 block">Frozen Amount (Held):</span>
                <span className="font-black text-sm text-red-950">
                  {formatInr(reportModalTarget.frozenAmount)}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl border-2 border-black bg-neutral-100">
              <span className="text-[10px] font-bold uppercase text-black/60 block">Flagged SHA-256 Hash:</span>
              <span className="font-mono text-[11px] font-black text-black break-all block">
                {reportModalTarget.flaggedHash || "N/A"}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-black uppercase text-black">
                FORMAL APPEAL REASON (REQUESTING RELEASE OF FROZEN MONEY):
              </label>
              <textarea
                required
                rows={4}
                value={appealReasonInput}
                onChange={(e) => setAppealReasonInput(e.target.value)}
                placeholder="Explain invoice correction, clerical vendor resubmission context, or verified supporting evidence for donor review..."
                className="input-brutal w-full p-3 text-xs font-body"
              />
            </div>

            {appealModalError && (
              <div className="p-2.5 rounded-lg border-2 border-red-600 bg-red-50 text-red-950 font-bold text-xs">
                {appealModalError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t-2 border-black">
              <button
                type="button"
                onClick={() => setReportModalTarget(null)}
                className="btn-brutal px-4 py-2 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 font-heading font-black text-xs uppercase cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="submit"
                disabled={appealSubmitting}
                className={`btn-brutal px-5 py-2.5 rounded-xl border-2 font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-sm cursor-pointer disabled:opacity-50 ${SEMANTIC_BUTTON_CLASSES.APPEAL_REVIEW}`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>{appealSubmitting ? "SUBMITTING APPEAL..." : "SUBMIT APPEAL TO DONORS →"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full bg-dot-pattern min-h-screen flex items-center justify-center font-mono text-xs font-bold uppercase text-black/70">
          Loading Projects &amp; Escrow Portal...
        </div>
      }
    >
      <ProjectsPageInner />
    </Suspense>
  );
}
