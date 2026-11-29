"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { useLedger } from "@/context/ledger-context";
import { useWeb3 } from "@/context/web3-provider";
import { useEscrowContract } from "@/lib/contracts/useEscrowContract";
import { OnChainTender, TENDER_VENDOR_ENTITIES } from "@/lib/contracts/escrowAbi";
import { formatInr, ethToInr, ethToInrRaw, inrToEth, formatInrLakhs } from "@/lib/currency";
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

export default function ProjectsPage() {
  const ledger = useLedger();
  const web3 = useWeb3();
  const { activeRole, toggleRole, tranches, releaseTranche, totalDonated } = ledger;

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

  // ── INTERACTIVE TENDER FUNDING CHECKOUT STATE ─────────────────
  const [selectedFundingTender, setSelectedFundingTender] = useState<OnChainTender | null>(null);

  // ── 3-STEP SEQUENTIAL TENDER-TO-PAYMENT FLOW STATE ───────────
  const [fundingStep, setFundingStep] = useState<1 | 2 | 3>(1);
  const [showSettledTenders, setShowSettledTenders] = useState<boolean>(false);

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

  // ── DONOR VIEW STATE: MULTI-RAIL CONTRIBUTION STATION ──────────
  const [donorTab, setDonorTab] = useState<"UPI" | "WIRE" | "CRYPTO" | "GOODS">("UPI");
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

  const proofFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleProofFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsHashingProofFile(true);
    setProofUploadSuccessMessage(null);
    setProofUploadErrorMessage(null);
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
    // Load Tranche #1 settled proof hash and bill reference
    setProofUploadBillRef("INV-2024-GSDA-001");
    setProofUploadFileName("GSDA_Borehole_Resistivity_Tomography_Scan.png");
    setProofUploadFileBytes(2451000);
    setProofUploadHash("0x7f9a88c2419a4e21b8f0471c9d648210375a004b901a8df9e874100c82fb1294");
  };

  const handleExecuteProofSubmission = (e: React.FormEvent) => {
    e.preventDefault();
    setProofUploadSuccessMessage(null);
    setProofUploadErrorMessage(null);

    const vendor =
      proofUploadVendorName ||
      TENDER_VENDOR_ENTITIES[activeTargetTender.tenderId]?.name ||
      "Vidarbha Certified Infrastructure Vendor";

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

    if (result.duplicate) {
      setProofUploadErrorMessage(result.error || "Blocked: Duplicate proof hash or bill detected.");
    } else {
      setProofUploadSuccessMessage(
        `✓ Proof & Bill Anchored! SHA-256 Hash (${result.record.sha256Hash.slice(0, 10)}...) verified unique. Attached to Tranche #${proofUploadTrancheId}.`
      );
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
    if (isProjectFullyFunded || preset > projectRemainingHeadroomInr) return;
    setFiatAmount(preset);
    setTenderFundAmountInr(preset);
    setTenderFundAmountEth(inrToEth(preset).toString());
    triggerUpiVerification(preset);
  }, [isProjectFullyFunded, projectRemainingHeadroomInr, triggerUpiVerification]);

  const handleSelectActiveTender = useCallback((tender: OnChainTender) => {
    setSelectedFundingTender(tender);
    setTenderFundReceipt(null);
    setTenderFundError(null);
    const tenderHeadroomInr = Math.round(tender.remainingAmount * 269280);
    const initialAmt = Math.min(25000, tenderHeadroomInr > 0 ? tenderHeadroomInr : 25000);
    setFiatAmount(initialAmt);
    setTenderFundAmountInr(initialAmt);
    setTenderFundAmountEth(inrToEth(initialAmt).toString());
    triggerUpiVerification(initialAmt);
    setFundingStep(2);
  }, [triggerUpiVerification]);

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

  // ── NGO PORTAL STATE: CAMPAIGNS & TENDERS ─────────────────────
  const [campaignTitle, setCampaignTitle] = useState("Rural Water Infrastructure Fund (Cluster 4)");
  const [targetBudgetEth, setTargetBudgetEth] = useState(50.0);
  const [earmarkCategory, setEarmarkCategory] = useState("Water Infrastructure");
  const [ngoTaxId, setNgoTaxId] = useState("NGO-REG-MH-2024-8841");
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Shareable Link Generator State
  const [selectedRail, setSelectedRail] = useState<"UPI" | "CRYPTO" | "NEFT">("UPI");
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

    if (numEth > maxAllowedEth + 0.0001) {
      setTenderFundError(
        `Cannot exceed remaining funding headroom of ${ethToInr(maxAllowedEth)}.`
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

  const handleSaveCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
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
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-8 flex flex-col gap-8">
        
        {/* Header Section */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline-flex items-center gap-2 bg-charcoal text-white border-2 border-black px-3.5 py-1.5 rounded-lg shadow-brutal-sm w-fit font-mono text-xs font-bold uppercase">
              {activeRole === "DONOR" ? (
                <>
                  <HeartHandshake className="w-4 h-4 text-emerald-400" />
                  <span>PUBLIC DONOR PORTAL // CONTRIBUTE &amp; VERIFY IMPACT</span>
                </>
              ) : (
                <>
                  <Building2 className="w-4 h-4 text-primary" />
                  <span>NGO OPERATIONS PORTAL // CAMPAIGNS, TENDERS &amp; DISBURSEMENTS</span>
                </>
              )}
            </div>

            {/* Quick Role Switcher */}
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-black/70">Current Mode:</span>
              <button
                onClick={toggleRole}
                className={`btn-brutal text-xs font-heading font-black px-3.5 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 ${
                  activeRole === "DONOR" ? "bg-white text-black hover:bg-sage" : "bg-primary text-black"
                }`}
              >
                <span>{activeRole === "DONOR" ? "DONOR VIEW (ACTIVE)" : "NGO PORTAL (ACTIVE)"}</span>
                <span className="text-[10px] opacity-70">SWITCH ⇄</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h1 className="font-heading font-black text-4xl sm:text-5xl md:text-6xl uppercase tracking-tighter text-black">
              PROJECTS &amp; FUNDING
            </h1>
            <p className="font-mono text-xs sm:text-sm text-black/70 max-w-xl">
              {activeRole === "DONOR"
                ? "Contribute directly through crypto, instant UPI, or bank wire. All capital is held in purpose-bound escrow and released only upon verified milestone evidence."
                : "Manage escrow-linked collection campaigns, generate frictionless multi-rail payment links, and bind vendor tender contracts on Base Sepolia."}
            </p>
          </div>
        </div>

        {/* ── Active Campaign Metrics Overview ───────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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

          <div className="card-brutal p-5 rounded-xl border-2 border-black flex flex-col gap-1.5 bg-sage/30">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase font-bold text-black/60">Disbursed / Vault</span>
              <span className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded border border-black uppercase ${
                isFrozen ? "bg-red-200 text-red-900" : "bg-emerald-200 text-emerald-900"
              }`}>
                {isFrozen ? "FROZEN" : "ESCROW SAFE"}
              </span>
            </div>
            <span className="font-heading font-black text-xl text-emerald-900 truncate" title={`${formatInr(safeReleasedInr)} / ${formatInr(safeVaultInr)}`}>
              {formatInr(safeReleasedInr)} / {formatInr(safeVaultInr)}
            </span>
            <span className="font-mono text-xs text-black/70 font-bold">
              Disbursed: {formatInr(safeReleasedInr)} • Vault: {formatInr(safeVaultInr)} (Sum: {formatInr(safeCommittedInr)})
            </span>
          </div>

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

        {/* ── Sub-Navigation: Directory View vs Tranche & Milestone Testbed ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-2 bg-white rounded-xl border-2 border-black shadow-brutal-sm font-mono text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setProjectsViewMode("DIRECTORY")}
              className={`btn-brutal text-xs font-heading font-black px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 cursor-pointer ${
                projectsViewMode === "DIRECTORY"
                  ? "bg-black text-white shadow-brutal-xs"
                  : "bg-white text-black hover:bg-sage"
              }`}
            >
              <FolderKanban className="w-4 h-4" />
              <span>1. CAMPAIGNS &amp; TENDERS DIRECTORY</span>
            </button>

            <button
              type="button"
              onClick={() => setProjectsViewMode("TESTBED")}
              className={`btn-brutal text-xs font-heading font-black px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 cursor-pointer ${
                projectsViewMode === "TESTBED"
                  ? "bg-primary text-black shadow-brutal-xs"
                  : "bg-white text-black hover:bg-sage"
              }`}
            >
              <Sliders className="w-4 h-4 text-black" />
              <span>2. TRANCHE &amp; MILESTONE RELEASE TESTBED</span>
              <span className="bg-charcoal text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase">
                SIMULATE 25% DRIP
              </span>
            </button>

            <button
              type="button"
              onClick={() => setProjectsViewMode("OCR_FLOW")}
              className={`btn-brutal text-xs font-heading font-black px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 cursor-pointer ${
                projectsViewMode === "OCR_FLOW"
                  ? "bg-brutal-red text-white shadow-brutal-xs"
                  : "bg-white text-black hover:bg-sage"
              }`}
            >
              <ScanLine className="w-4 h-4" />
              <span>3. ⚡ TEST AUTOMATED OCR &amp; AUTO-FREEZE</span>
              <span className="bg-primary text-black text-[9px] font-mono font-black px-1.5 py-0.5 rounded uppercase">
                OVER-BUDGET SIM
              </span>
            </button>
          </div>

          <div className="text-[11px] font-mono text-black/70 font-bold px-2">
            {projectsViewMode === "DIRECTORY" ? (
              <span>Viewing on-chain active campaigns &amp; verified vendor tender locks</span>
            ) : projectsViewMode === "TESTBED" ? (
              <span>Simulating 4x 25% milestone work gating &amp; on-chain disbursements</span>
            ) : (
              <span>Simulating automated OCR work-verification and over-budget auto-freeze circuit breaker</span>
            )}
          </div>
        </div>

        {projectsViewMode === "DIRECTORY" ? (
          <>
            {/* ── 3-STEP SEQUENTIAL TENDER-TO-PAYMENT FLOW ──────────────── */}
            {/* Breadcrumb / Stepper Navigation Bar */}
            <div className="card-brutal p-4 rounded-xl border-2 border-black bg-white shadow-brutal-sm flex flex-col md:flex-row items-center justify-between gap-4 font-mono text-xs">
              <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap">
                {/* Step 1 Pill */}
                <button
                  type="button"
                  onClick={() => setFundingStep(1)}
                  className={`btn-brutal flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-black font-bold uppercase transition-all cursor-pointer ${
                    fundingStep === 1
                      ? "bg-black text-white shadow-brutal-xs"
                      : "bg-sage/40 text-black hover:bg-sage shadow-brutal-xs"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                      fundingStep === 1 ? "bg-primary text-black" : "bg-black text-white"
                    }`}
                  >
                    1
                  </span>
                  <span>1. ACTIVE TENDERS ONLY</span>
                </button>

                <ChevronRight className="w-4 h-4 text-black/50 shrink-0" />

                {/* Step 2 Pill */}
                <button
                  type="button"
                  onClick={() => {
                    if (selectedFundingTender || activeTenders.length > 0) {
                      if (!selectedFundingTender && activeTenders.length > 0) {
                        setSelectedFundingTender(activeTenders[0]);
                      }
                      setFundingStep(2);
                    }
                  }}
                  className={`btn-brutal flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-black font-bold uppercase transition-all cursor-pointer ${
                    fundingStep === 2
                      ? "bg-black text-white shadow-brutal-xs"
                      : fundingStep > 2
                      ? "bg-sage/40 text-black hover:bg-sage shadow-brutal-xs"
                      : "bg-gray-100 text-black/60 hover:bg-sage/30 shadow-brutal-xs"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                      fundingStep === 2 ? "bg-primary text-black" : "bg-black text-white"
                    }`}
                  >
                    2
                  </span>
                  <span>2. TRANCHES &amp; COLLECTED FUNDS</span>
                </button>

                <ChevronRight className="w-4 h-4 text-black/50 shrink-0" />

                {/* Step 3 Pill */}
                <button
                  type="button"
                  onClick={() => {
                    if (selectedFundingTender || activeTenders.length > 0) {
                      if (!selectedFundingTender && activeTenders.length > 0) {
                        setSelectedFundingTender(activeTenders[0]);
                      }
                      setFundingStep(3);
                    }
                  }}
                  className={`btn-brutal flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-black font-bold uppercase transition-all cursor-pointer ${
                    fundingStep === 3
                      ? "bg-primary text-black shadow-brutal-xs font-black"
                      : "bg-gray-100 text-black/60 hover:bg-primary/30 shadow-brutal-xs"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                      fundingStep === 3 ? "bg-black text-white" : "bg-black text-white"
                    }`}
                  >
                    3
                  </span>
                  <span>3. PAYMENT (ZERO GAS)</span>
                </button>
              </div>

              {/* Active Tender Linked Context Pill */}
              <div className="flex items-center gap-2 bg-sage px-3 py-1.5 rounded-lg border border-black font-mono text-[11px] font-bold text-black self-end md:self-auto shadow-brutal-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                <span>BOUND: TENDER #{activeTargetTender.tenderId}</span>
                <span className="text-black/70 font-normal">
                  ({ethToInr(activeTargetTender.remainingAmount)} REMAINING)
                </span>
              </div>
            </div>

            {/* ══════════════════════════════════════════════════════════════
                STEP 1: ACTIVE TENDERS ONLY
               ══════════════════════════════════════════════════════════════ */}
            {fundingStep === 1 && (
              <div className="card-brutal p-6 sm:p-8 rounded-2xl flex flex-col gap-6 border-2 border-black shadow-brutal-lg bg-white">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-black">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary border-2 border-black flex items-center justify-center shadow-brutal-sm">
                      <FileCode className="w-5 h-5 text-black" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="bg-charcoal text-white text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase">
                          STEP 1 OF 3
                        </span>
                        <h2 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                          ACTIVE PROCUREMENT TENDERS
                        </h2>
                      </div>
                      <p className="font-mono text-xs text-black/70 pt-0.5">
                        Filtered list of tenders currently accepting contributions on-chain. Capital is vendor-locked and released only against verified milestones.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="bg-sage text-black font-mono text-[11px] font-black px-3 py-1.5 rounded-lg border border-black uppercase flex items-center gap-1.5 shadow-brutal-xs">
                      <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                      <span>{activeTenders.length} ACTIVE TENDERS ACCEPTING FUNDS</span>
                    </span>

                    {activeRole === "NGO" && (
                      <button
                        onClick={() => setIsAddTenderOpen(true)}
                        className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-3.5 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                      >
                        <PlusCircle className="w-4 h-4 text-black" />
                        <span>+ ADD TENDER</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Active Tenders Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {activeTenders.map((tender) => {
                    const capEth = tender.allocatedCap || 1.0;
                    const releasedEth = tender.releasedAmount || 0;
                    const remainingEth = Math.max(0, tender.remainingAmount ?? (capEth - releasedEth));
                    const capInr = Math.round(capEth * 269280);
                    const releasedInr = Math.round(releasedEth * 269280);
                    const remainingInr = Math.round(remainingEth * 269280);
                    const pct = tender.utilizationPct ?? Math.min(100, Math.round((releasedEth / capEth) * 100));

                    return (
                      <div
                        key={tender.tenderId}
                        onClick={() => handleSelectActiveTender(tender)}
                        className="card-tactile p-5 sm:p-6 rounded-2xl border-2 border-black flex flex-col justify-between gap-4 bg-white cursor-pointer group"
                      >
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="bg-charcoal text-white text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black">
                              TENDER #{tender.tenderId}
                            </span>
                            <span className="bg-sage text-emerald-950 text-[9px] font-mono font-extrabold px-2 py-0.5 rounded border border-black uppercase flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                              <span>ACTIVE FUNDING</span>
                            </span>
                          </div>

                          <h3 className="font-heading font-black text-base text-black uppercase leading-snug group-hover:text-primary-dark transition-colors line-clamp-2">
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
                            <span className="font-bold text-black/80">{formatInr(releasedInr)} ({pct}%)</span>
                          </div>

                          <div className="flex items-center justify-between text-[11px] p-2 rounded-lg bg-sage/50 border border-black">
                            <span className="text-black font-extrabold uppercase">Remaining Headroom:</span>
                            <span className="font-black text-emerald-900 text-xs">{formatInr(remainingInr)}</span>
                          </div>

                          {/* Segmented Visual Progress Bar */}
                          <div className="flex flex-col gap-1 mt-1">
                            <div className="flex items-center justify-between text-[10px] font-mono font-bold text-black/60">
                              <span>DISBURSED: {pct}%</span>
                              <span>HEADROOM: {100 - pct}%</span>
                            </div>
                            <div className="progress-segmented">
                              <div
                                className="bg-primary border-r border-black h-full transition-all duration-300"
                                style={{ width: `${pct}%` }}
                                title={`Disbursed: ${pct}%`}
                              />
                              <div
                                className="bg-sage/40 h-full transition-all duration-300"
                                style={{ width: `${100 - pct}%` }}
                                title={`Headroom: ${100 - pct}%`}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Card Footer Action */}
                        <div className="flex items-center gap-2 pt-2 border-t border-black/20">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectActiveTender(tender);
                            }}
                            className="btn-tactile flex-1 py-2.5 px-3 rounded-xl bg-primary group-hover:bg-yellow-400 font-heading font-black text-xs text-black text-center uppercase tracking-tight flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Coins className="w-3.5 h-3.5 text-black" />
                            <span>SELECT TENDER &amp; VIEW TRANCHES →</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTestbedTenderId(tender.tenderId);
                              setProjectsViewMode("TESTBED");
                            }}
                            className="btn-tactile py-2.5 px-2.5 rounded-xl bg-white hover:bg-sage font-heading font-black text-xs text-black text-center uppercase tracking-tight flex items-center justify-center gap-1 cursor-pointer shrink-0"
                            title="Simulate milestone drip release"
                          >
                            <Sliders className="w-3.5 h-3.5 text-black" />
                            <span>DRIP</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Subtle Settled / Fully Funded Tenders Section */}
                <div className="pt-4 border-t-2 border-black/20 flex flex-col gap-3 font-mono text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-black/60 uppercase">
                      Archived / Settled Tenders ({settledTenders.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSettledTenders((prev) => !prev)}
                      className="btn-brutal text-[11px] font-mono font-bold px-3 py-1 rounded-lg border border-black bg-white hover:bg-sage flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                    >
                      <span>{showSettledTenders ? "Hide Settled Tenders ▲" : "Show Settled / Fully Funded Tenders ▼"}</span>
                    </button>
                  </div>

                  {showSettledTenders && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                      {settledTenders.map((tender) => (
                        <div
                          key={tender.tenderId}
                          onClick={() => handleSelectActiveTender(tender)}
                          className="card-brutal p-4 rounded-xl border-2 border-black/40 bg-gray-50 hover:bg-white hover:border-black transition-all cursor-pointer flex flex-col justify-between gap-3 shadow-sm hover:shadow-brutal-sm group"
                        >
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                              <span className="bg-charcoal text-white text-[9px] font-mono font-black px-2 py-0.5 rounded">
                                TENDER #{tender.tenderId}
                              </span>
                              <span className="bg-emerald-100 text-emerald-900 border border-emerald-600 text-[9px] font-black px-2 py-0.5 rounded uppercase">
                                ✓ 100% SETTLED &amp; VERIFIED
                              </span>
                            </div>
                            <h4 className="font-heading font-black text-xs text-black uppercase leading-tight line-clamp-1">
                              {tender.title}
                            </h4>
                            <p className="text-[10px] text-black/60 font-mono">
                              Vendor: {TENDER_VENDOR_ENTITIES[tender.tenderId]?.name || "Certified Vendor"}
                            </p>
                          </div>
                          <div className="pt-2 border-t border-black/10 flex items-center justify-between text-[10px]">
                            <span>Cap: {ethToInr(tender.allocatedCap)}</span>
                            <span className="text-emerald-900 font-black">All Deliverables Disbursed</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ══════════════════════════════════════════════════════════════
                STEP 2: TRANCHES & TOTAL FUNDS COLLECTED (LINKED TO TENDER)
               ══════════════════════════════════════════════════════════════ */}
            {fundingStep === 2 && (
              <div className="card-brutal p-6 sm:p-8 rounded-2xl flex flex-col gap-6 border-2 border-black shadow-brutal-lg bg-white">
                {/* Header with Back Button */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-black">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setFundingStep(1)}
                      className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4 text-black" />
                      <span>← BACK TO ACTIVE TENDERS</span>
                    </button>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="bg-charcoal text-white text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase">
                          STEP 2 OF 3
                        </span>
                        <h2 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                          TRANCHES &amp; TOTAL FUNDS COLLECTED
                        </h2>
                      </div>
                      <p className="font-mono text-xs text-black/70 pt-0.5">
                        Linked directly to Tender #{activeTargetTender.tenderId}. Milestone progression strictly controls on-chain payouts against proof of work.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={activeTargetTender.remainingAmount <= 0.0001}
                    onClick={() => setFundingStep(3)}
                    className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-2 shadow-brutal-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span>CONTINUE TO PAYMENT →</span>
                    <ArrowRight className="w-4 h-4 text-black" />
                  </button>
                </div>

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

                      <button
                        type="button"
                        onClick={ledger.dismissMalpracticeAlert}
                        className="btn-brutal bg-white hover:bg-red-100 text-red-950 font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-red-600 uppercase flex items-center gap-1 shadow-brutal-xs cursor-pointer"
                      >
                        <X className="w-4 h-4 text-red-700" />
                        <span>DISMISS ALERT</span>
                      </button>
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
                        <span className="font-bold text-red-800 block text-[10px] uppercase">Escrow Protection Guarantee:</span>
                        <span className="font-black text-red-950 text-xs block">₹0.00 DISBURSED</span>
                        <span className="text-red-900 text-[10px] font-bold block">100% Donor Funds Preserved</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Selected Tender Hero Card */}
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

                      {/* 4 Milestone Progression Carousel */}
                      <div className="flex flex-col gap-3">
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

                          const renderStep2TrancheCard = (tranche: typeof allTranches[0]) => (
                            <div
                              key={tranche.id}
                              className={`card-tactile rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 border-2 border-black h-full ${
                                tranche.isDone
                                  ? "bg-sage/30"
                                  : tranche.isOpenForFunding
                                  ? "bg-amber-50/80 ring-2 ring-primary shadow-brutal"
                                  : "bg-white"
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
                                        className={`text-[9px] font-black px-2 py-0.5 rounded border border-black uppercase ${
                                          tranche.isDone
                                            ? "bg-emerald-200 text-emerald-950"
                                            : tranche.isOpenForFunding
                                            ? "bg-primary text-black font-extrabold animate-pulse"
                                            : "bg-neutral-100 text-black/70"
                                        }`}
                                      >
                                        {tranche.isOpenForFunding
                                          ? "⚡ OPEN FOR FUNDING • NEXT TARGET"
                                          : tranche.status}
                                      </span>
                                    </div>
                                    <h4 className="font-heading font-black text-sm sm:text-base text-black uppercase leading-tight pt-0.5">
                                      {tranche.name}
                                    </h4>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <div className="font-heading font-black text-base text-black">
                                      {formatInr(tranche.amountInr)}
                                    </div>
                                    <div className="text-[10px] text-black/60 font-bold">
                                      {tranche.pctDrip}% DRIP
                                    </div>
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
                                      {tranche.isDone
                                        ? "100% VERIFIED & SETTLED"
                                        : tranche.isOpenForFunding
                                        ? "ACTIVE TARGET"
                                        : "LOCKED STAGE"}
                                    </span>
                                  </div>
                                  <div className="progress-segmented">
                                    <div
                                      className={`h-full transition-all duration-300 ${
                                        tranche.isDone
                                          ? "bg-emerald-500 w-full"
                                          : tranche.isOpenForFunding
                                          ? "bg-primary w-2/3"
                                          : "bg-neutral-300 w-0"
                                      }`}
                                    />
                                  </div>
                                </div>

                                {/* Tranche #1 Completed Photo Evidence Gallery */}
                                {tranche.id === 1 && (
                                  <div className="mt-1 pt-2.5 border-t border-black/20 flex flex-col gap-2">
                                    <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                                      <span className="flex items-center gap-1 text-emerald-950 font-black">
                                        <Camera className="w-3.5 h-3.5 text-emerald-700" />
                                        FIELD PROOF EVIDENCE (2 PHOTOS)
                                      </span>
                                      <span className="text-black/60 font-mono text-[9px]">CLICK TO VIEW</span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                      {TRANCHE_1_EVIDENCE.map((item) => (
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
                                        3/3 Verifier Quorum Approved
                                      </span>
                                      <CompactHashBadge hash="0x7f9a88c2419a4e21b8f0471c9d648210375a004b901a8df9e874100c82fb1294" label="PROOF" />
                                    </div>
                                  </div>
                                )}

                                {/* Tranche #2 Trust Note & Direct Fund Action */}
                                {tranche.id === 2 && tranche.isOpenForFunding && (
                                  <div className="mt-1 pt-2 border-t border-black/20 flex flex-col gap-2">
                                    <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-400 text-[10px] font-mono text-emerald-950 flex items-center gap-1.5 font-bold">
                                      <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                                      <span>Prior Tranche #1 Verified with Photo Evidence</span>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={tenderRemainingInr <= 0}
                                      onClick={() => {
                                        setSelectedTargetTranche(2);
                                        setFundingStep(3);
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
                                {tranche.isDone ? (
                                  <span className="text-[10px] font-bold text-emerald-800 flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>100% DISBURSED</span>
                                  </span>
                                ) : tranche.isOpenForFunding ? (
                                  <span className="text-[10px] font-black bg-primary text-black px-2 py-0.5 rounded border border-black">
                                    READY TO FUND
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-bold text-black/60 flex items-center gap-1">
                                    <Lock className="w-3 h-3 text-black/40" />
                                    <span>ESCROW LOCKED</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          );

                          return (
                            <div className="flex flex-col gap-3">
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
                            </div>
                          );
                        })()}

                        {/* Audit Identity Check */}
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
                      </div>

                      {/* ══════════════════════════════════════════════════════════════
                          TRANCHE PROOF & BILL UPLOAD (INTEGRITY GATE & HASH CHECK)
                         ══════════════════════════════════════════════════════════════ */}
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
                              <span>1. UPLOAD PROOF &amp; BILL</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setProofUploadTab("PROOFS_LOG")}
                              className={`btn-brutal text-xs font-heading font-black px-3.5 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 cursor-pointer ${
                                proofUploadTab === "PROOFS_LOG" ? "bg-black text-white" : "bg-white text-black hover:bg-sage"
                              }`}
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              <span>2. VERIFIED PROOF LOG ({ledger.trancheProofs.filter((p) => p.tenderId === activeTargetTender.tenderId).length})</span>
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
                                  <span className="font-heading font-black text-xs text-black uppercase truncate max-w-[240px]">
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

                                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-black/10">
                                    <span className="text-black/60 font-bold uppercase">Locked Address:</span>
                                    <span className="font-mono text-[10px] text-black/80 truncate max-w-[200px]" title={activeTargetTender.winningVendor}>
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

                            {/* Feedback Notifications */}
                            {proofUploadSuccessMessage && (
                              <div className="p-3 rounded-lg bg-emerald-100 border-2 border-emerald-600 font-mono text-xs text-emerald-950 font-bold flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                                <span>{proofUploadSuccessMessage}</span>
                              </div>
                            )}

                            {proofUploadErrorMessage && (
                              <div className="p-3 rounded-lg bg-red-100 border-2 border-red-600 font-mono text-xs text-red-950 font-bold flex items-center gap-2">
                                <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                                <span>{proofUploadErrorMessage}</span>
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
                                            : "bg-red-200 text-red-950 border-red-600"
                                        }`}
                                      >
                                        {proof.status === "VERIFIED" ? "✓ VERIFIED UNIQUE" : "BLOCKED DUPLICATE"}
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

                                    <div className="p-2 rounded bg-neutral-100 flex items-center justify-between gap-2 text-[10px]">
                                      <span className="font-mono text-black truncate" title={proof.sha256Hash}>
                                        Hash: {proof.sha256Hash}
                                      </span>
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
                                ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Action Footer */}
                      <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t-2 border-black">
                        <button
                          type="button"
                          onClick={() => setFundingStep(1)}
                          className="btn-brutal px-4 py-2.5 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4 text-black" />
                          <span>← BACK TO ACTIVE TENDERS</span>
                        </button>

                        <button
                          type="button"
                          disabled={tenderRemainingInr <= 0}
                          onClick={() => {
                            setSelectedTargetTranche(2);
                            setFundingStep(3);
                          }}
                          className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-sm px-6 py-3 rounded-xl uppercase tracking-tight flex items-center justify-center gap-2 shadow-brutal cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <span>
                            {tenderRemainingInr > 0
                              ? `FUND NEXT OPEN TRANCHE (TRANCHE #2: ₹${formatInr(m2Inr)}) →`
                              : "✓ TENDER 100% FULLY FUNDED"}
                          </span>
                          <ArrowRight className="w-4 h-4 text-black" />
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* ══════════════════════════════════════════════════════════════
                STEP 3: PAYMENT SCREEN (ZERO GAS RELAYER & DYNAMIC QR)
               ══════════════════════════════════════════════════════════════ */}
            {fundingStep === 3 && (
              <div className="card-brutal p-6 sm:p-8 rounded-2xl flex flex-col gap-6 border-2 border-black shadow-brutal-lg bg-white">
                {/* Header with Back to Tranches Button */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-black">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setFundingStep(2)}
                      className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-white hover:bg-sage font-heading font-black text-xs uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4 text-black" />
                      <span>← BACK TO TRANCHES</span>
                    </button>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="bg-charcoal text-white text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase">
                          STEP 3 OF 3
                        </span>
                        <h2 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                          CONTRIBUTE TO TENDER #{activeTargetTender.tenderId}
                        </h2>
                      </div>
                      <p className="font-mono text-xs text-black/70 pt-0.5">
                        Direct on-chain escrow contribution pre-bound to Tender #{activeTargetTender.tenderId}. Instant 80G tax receipt and zero gas fees.
                      </p>
                    </div>
                  </div>

                  {/* Multi-Rail Switcher Tabs */}
                  <div className="flex items-center gap-2">
                    {[
                      { id: "UPI", label: "⚡ INSTANT UPI / QR", icon: "₹" },
                      { id: "WIRE", label: "🏦 BANK NEFT / RTGS", icon: "🏛" },
                      { id: "CRYPTO", label: "🔗 WEB3 CRYPTO", icon: "Ξ" },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setDonorTab(tab.id as any)}
                        className={`btn-brutal text-xs font-heading font-black px-3 py-2 rounded-lg flex items-center gap-1.5 uppercase tracking-tight ${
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

                {/* If Receipt is present, show Completed Receipt */}
                {tenderFundReceipt ? (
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

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTenderFundReceipt(null);
                          setFundingStep(1);
                        }}
                        className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4 text-black" />
                        <span>← BACK TO ACTIVE TENDERS</span>
                      </button>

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
                ) : (
                  <>
                    {/* TAB 1: INSTANT UPI / FIAT GATEWAY */}
                    {donorTab === "UPI" && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start font-mono text-xs">
                        <div className="flex flex-col gap-4">
                          {isProjectFullyFunded && (
                            <div className="p-3 rounded-lg bg-emerald-100 border-2 border-emerald-600 font-mono text-xs text-emerald-950 font-bold flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                              <span>🏆 100% FULLY FUNDED: The cluster budget target of ₹1,34,64,000 has been reached. New deposits are disabled.</span>
                            </div>
                          )}

                          {/* Single-Click Preset Selection (Manual typing removed) */}
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] uppercase font-bold text-black/70">
                                Selected Contribution (1-Click Presets):
                              </label>
                              <span className="text-[10px] text-black/50 font-mono">
                                No manual typing • Fixed Escrow Presets
                              </span>
                            </div>

                            {/* Read-Only Selected Amount Pill */}
                            <div className="px-4 py-3 rounded-xl border-2 border-black bg-white flex items-center justify-between shadow-brutal-sm">
                              <div className="flex items-center gap-2">
                                <span className="font-heading font-black text-lg text-black">
                                  {formatInr(fiatAmount)}
                                </span>
                                <span className="bg-sage px-2 py-0.5 rounded border border-black font-heading font-black text-[11px]">
                                  INR
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="bg-primary/30 border border-black text-black text-[10px] font-mono font-bold px-2 py-0.5 rounded">
                                  1-CLICK SELECTED
                                </span>
                              </div>
                            </div>

                            {/* Presets Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                              {[5000, 25000, 100000, 500000].map((preset) => {
                                const tenderRemainingInr = Math.round(activeTargetTender.remainingAmount * 269280);
                                const isPresetDisabled = isProjectFullyFunded || preset > tenderRemainingInr;
                                const isSelected = fiatAmount === preset;
                                return (
                                  <button
                                    key={preset}
                                    type="button"
                                    disabled={isPresetDisabled}
                                    onClick={() => handleSelectUpiPreset(preset)}
                                    className={`btn-brutal text-xs font-mono font-bold py-2.5 px-2 rounded-lg border-2 border-black flex flex-col items-center justify-center transition-all ${
                                      isPresetDisabled
                                        ? "opacity-35 cursor-not-allowed bg-gray-100 text-black/40 shadow-none border-gray-400"
                                        : isSelected
                                        ? "bg-black text-white shadow-brutal-sm scale-[1.02]"
                                        : "bg-white text-black hover:bg-sage shadow-brutal-sm"
                                    }`}
                                  >
                                    <span>{formatInr(preset)}</span>
                                    <span className={`text-[9px] font-normal ${isSelected ? "text-primary" : "text-black/60"}`}>
                                      {preset === 5000 ? "Micro Grant" : preset === 25000 ? "Standard" : preset === 100000 ? "Sub-Milestone" : "Major Grant"}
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
                                    disabled={isProjectFullyFunded}
                                    onClick={() => handleSelectUpiPreset(tenderRemainingInr)}
                                    className={`btn-brutal text-xs font-mono font-bold py-2 px-3 rounded-lg border-2 border-black flex items-center justify-between ${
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
                            disabled={isVerifyingUpi || !upiQrReady || isSubmittingTenderFund || isProjectFullyFunded || fiatAmount <= 0}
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
                                  {isProjectFullyFunded
                                    ? "✓ 100% FULLY FUNDED (CAP REACHED)"
                                    : isSubmittingTenderFund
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

                    {/* TAB 2: BANK WIRE / NEFT */}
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

                    {/* TAB 3: WEB3 CRYPTO */}
                    {donorTab === "CRYPTO" && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start font-mono text-xs">
                        <div className="flex flex-col gap-4">
                          <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase font-bold text-black/70">Contribution Amount (ETH):</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                step="0.5"
                                min="0.01"
                                value={cryptoAmount}
                                onChange={(e) => {
                                  setCryptoAmount(e.target.value);
                                  setTenderFundAmountEth(e.target.value);
                                }}
                                className="px-3.5 py-2.5 rounded-lg border-2 border-black font-bold text-sm bg-white text-black flex-1 shadow-brutal-sm focus:outline-none"
                              />
                              <span className="bg-primary px-3 py-2.5 rounded-lg border-2 border-black font-heading font-black text-xs">
                                ETH
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleExecuteTenderFund("CRYPTO")}
                            disabled={isSubmittingTenderFund || isProjectFullyFunded}
                            className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-sm py-3.5 rounded-xl uppercase tracking-tight flex items-center justify-center gap-2 shadow-brutal cursor-pointer disabled:opacity-50"
                          >
                            <Coins className="w-4 h-4 text-black" />
                            <span>
                              {isSubmittingTenderFund
                                ? "EXECUTING CONTRACT WRITE..."
                                : `LOCK ${cryptoAmount} ETH DIRECTLY IN ESCROW CONTRACT`}
                            </span>
                          </button>
                        </div>

                        <div className="border-2 border-black rounded-xl p-5 bg-white flex flex-col gap-3 shadow-brutal-sm">
                          <h4 className="font-heading font-black text-sm uppercase text-black">Smart Contract Deposit Details:</h4>
                          <div className="space-y-2 text-xs">
                            <div><strong>Contract:</strong> PurposeBoundEscrow.sol</div>
                            <div><strong>Network:</strong> Base Sepolia / Polygon Amoy</div>
                            <div><strong>Address:</strong> <span className="font-mono text-[10px] break-all">{contractAddress}</span></div>
                            <div><strong>Earmark:</strong> Tender #{activeTargetTender.tenderId}</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

        {/* ── NGO PORTAL: OPERATIONS DECK (PAYMENT LINKS & INVOICE CLAIMS) ──── */}
        {activeRole === "NGO" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            
            {/* Left Column: Multi-Rail Donation Links & QR Generator */}
            <div className="card-brutal p-6 sm:p-7 rounded-2xl flex flex-col gap-5 border-2 border-black shadow-brutal-lg">
              <div className="flex items-center justify-between pb-3 border-b-2 border-black">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary border-2 border-black flex items-center justify-center">
                    <QrCode className="w-4 h-4 text-black" />
                  </div>
                  <div>
                    <h3 className="font-heading font-black text-lg text-black uppercase">
                      GENERATE SHAREABLE DONATION LINKS
                    </h3>
                    <span className="font-mono text-[10px] text-black/60 font-bold uppercase">
                      Broadcast multi-rail collection channels to donors
                    </span>
                  </div>
                </div>
                <span className="bg-sage text-black font-mono text-[10px] font-black px-2 py-0.5 rounded border border-black uppercase">
                  Zero Intermediary
                </span>
              </div>

              {/* Select Rail Tabs */}
              <div className="flex items-center gap-2">
                {[
                  { id: "UPI", label: "INSTANT UPI / QR", icon: "₹" },
                  { id: "CRYPTO", label: "WEB3 CRYPTO", icon: "Ξ" },
                  { id: "NEFT", label: "BANK NEFT / RTGS", icon: "🏛" },
                ].map((rail) => (
                  <button
                    key={rail.id}
                    onClick={() => setSelectedRail(rail.id as any)}
                    className={`btn-brutal text-xs font-heading font-black px-3.5 py-2 rounded-lg flex items-center gap-1.5 uppercase tracking-tight flex-1 justify-center ${
                      selectedRail === rail.id
                        ? "bg-charcoal text-white"
                        : "bg-white text-black hover:bg-sage"
                    }`}
                  >
                    <span className="font-mono font-black">{rail.icon}</span>
                    <span>{rail.label}</span>
                  </button>
                ))}
              </div>

              {/* Link & QR Preview Box */}
              <div className="border-2 border-black rounded-xl p-5 bg-primary/10 flex flex-col sm:flex-row items-center gap-5 shadow-brutal-sm">
                <div className="w-32 h-32 bg-white border-2 border-black rounded-xl p-2.5 flex items-center justify-center shrink-0 shadow-brutal-sm">
                  <svg viewBox="0 0 100 100" className="w-full h-full">
                    <rect width="100" height="100" fill="#ffffff" />
                    <rect x="10" y="10" width="25" height="25" fill="#000000" />
                    <rect x="15" y="15" width="15" height="15" fill="#ffffff" />
                    <rect x="18" y="18" width="9" height="9" fill="#000000" />
                    <rect x="65" y="10" width="25" height="25" fill="#000000" />
                    <rect x="70" y="15" width="15" height="15" fill="#ffffff" />
                    <rect x="73" y="18" width="9" height="9" fill="#000000" />
                    <rect x="10" y="65" width="25" height="25" fill="#000000" />
                    <rect x="15" y="70" width="15" height="15" fill="#ffffff" />
                    <rect x="18" y="73" width="9" height="9" fill="#000000" />
                    <rect x="45" y="15" width="10" height="10" fill="#000000" />
                    <rect x="45" y="45" width="10" height="10" fill="#000000" />
                    <rect x="65" y="45" width="10" height="10" fill="#000000" />
                    <rect x="45" y="65" width="10" height="10" fill="#000000" />
                    <rect x="65" y="65" width="25" height="25" fill="#000000" />
                  </svg>
                </div>

                <div className="flex flex-col gap-2 w-full font-mono text-xs">
                  <div>
                    <span className="text-black/60 font-bold uppercase text-[10px]">Destination Earmark:</span>
                    <p className="font-extrabold text-sm text-black">
                      {selectedRail === "UPI" && "ngo.water.escrow@icici"}
                      {selectedRail === "CRYPTO" && contractAddress}
                      {selectedRail === "NEFT" && "ICICI Bank Ltd — A/C 9012 (FCRA Escrow)"}
                    </p>
                  </div>
                  <div className="text-[11px] text-black/70">
                    {selectedRail === "UPI" && "Generates instant cryptographic receipt hash and Guest Reference ID on payment."}
                    {selectedRail === "CRYPTO" && "Direct deposit on Base Sepolia EVM earmarked for Water Infrastructure."}
                    {selectedRail === "NEFT" && "Statutory bank wire settlement with UTR reconciliation."}
                  </div>
                </div>
              </div>

              {/* Shareable Link Input with Copy Button */}
              <div className="flex flex-col gap-1.5 font-mono text-xs">
                <label className="text-[10px] uppercase font-bold text-black/70">
                  Shareable Donor Contribution Link:
                </label>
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
            </div>

            {/* Right Column: Submit Vendor Invoice for Milestone Release */}
            <div className="card-brutal p-6 sm:p-7 rounded-2xl flex flex-col gap-5 border-2 border-black shadow-brutal-lg">
              <div className="flex items-center justify-between pb-3 border-b-2 border-black">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-sage border-2 border-black flex items-center justify-center">
                    <FileCheck2 className="w-4 h-4 text-black" />
                  </div>
                  <div>
                    <h3 className="font-heading font-black text-lg text-black uppercase">
                      SUBMIT INVOICE &amp; RELEASE TRANCHE
                    </h3>
                    <span className="font-mono text-[10px] text-black/60 font-bold uppercase">
                      Cryptographic proof against deterministic semantic nullifier
                    </span>
                  </div>
                </div>
                <span className="bg-primary text-black font-mono text-[10px] font-black px-2 py-0.5 rounded border border-black uppercase">
                  Milestone Proof
                </span>
              </div>

              <form onSubmit={handleSubmitTrancheClaim} className="flex flex-col gap-3.5">
                <div className="flex flex-col gap-1 font-mono text-xs">
                  <label className="text-[10px] uppercase font-bold text-black/70">
                    Select Milestone Tranche:
                  </label>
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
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

                <button
                  type="submit"
                  disabled={isSubmittingClaim}
                  className="btn-brutal bg-charcoal hover:bg-black text-white font-heading font-black text-xs py-3 rounded-xl uppercase tracking-tight flex items-center justify-center gap-2 shadow-brutal-sm disabled:opacity-50 mt-1 cursor-pointer"
                >
                  <Coins className="w-4 h-4 text-primary" />
                  <span>{isSubmittingClaim ? "VERIFYING PROOF ON-CHAIN..." : "SUBMIT CLAIM & RELEASE TRANCHE"}</span>
                </button>
              </form>
            </div>

          </div>
        )}

        {/* ── NGO PORTAL: CONFIGURE NEW CAMPAIGN PANEL ───────────── */}
        {activeRole === "NGO" && (
          <div className="card-brutal p-6 sm:p-7 rounded-2xl flex flex-col gap-5 border-2 border-black shadow-brutal-lg">
            <div className="flex items-center justify-between pb-3 border-b-2 border-black">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary border-2 border-black flex items-center justify-center font-heading font-black">
                  <PlusCircle className="w-4 h-4 text-black" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-lg text-black uppercase">
                    CONFIGURE NEW COLLECTION CAMPAIGN
                  </h3>
                  <span className="font-mono text-[10px] text-black/60 font-bold uppercase">
                    Set target budget, purpose earmark, and milestone tranche schedule
                  </span>
                </div>
              </div>
              <span className="bg-sage text-black font-mono text-[10px] font-black px-2 py-0.5 rounded border border-black uppercase">
                Smart Escrow Linked
              </span>
            </div>

            <form onSubmit={handleSaveCampaign} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 font-mono text-xs">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-black/70">Campaign Title:</label>
                <input
                  type="text"
                  value={campaignTitle}
                  onChange={(e) => setCampaignTitle(e.target.value)}
                  className="px-3 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-black/70">Purpose Earmark:</label>
                <select
                  value={earmarkCategory}
                  onChange={(e) => setEarmarkCategory(e.target.value)}
                  className="px-3 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
                >
                  <option value="Water Infrastructure">Water Infrastructure</option>
                  <option value="Healthcare & Triage">Healthcare &amp; Triage</option>
                  <option value="Rural Education">Rural Education</option>
                  <option value="Disaster Relief">Disaster Relief</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-black/70">Target Budget (ETH):</label>
                <input
                  type="number"
                  step="5"
                  value={targetBudgetEth}
                  onChange={(e) => setTargetBudgetEth(parseFloat(e.target.value))}
                  className="px-3 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-black/70">NGO FCRA Reg / Tax ID:</label>
                <input
                  type="text"
                  value={ngoTaxId}
                  onChange={(e) => setNgoTaxId(e.target.value)}
                  className="px-3 py-2 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
                />
              </div>

              <div className="col-span-full flex items-center justify-between pt-2 border-t border-black/20">
                {savedSuccess ? (
                  <div className="flex items-center gap-1.5 text-emerald-800 font-extrabold text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>✓ Campaign Parameters Anchored to PurposeBoundEscrow.sol!</span>
                  </div>
                ) : (
                  <p className="font-mono text-xs text-black/60">
                    Parameters enforce on-chain cryptographic earmark verification (`keccak256(category)`).
                  </p>
                )}

                <button
                  type="submit"
                  className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-2.5 rounded-lg border-2 border-black uppercase tracking-tight shadow-brutal-sm cursor-pointer"
                >
                  SAVE &amp; ANCHOR CAMPAIGN
                </button>
              </div>
            </form>
          </div>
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
                  <span className="font-mono text-[11px] font-black text-black truncate block" title={previewEvidence.proofHash}>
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
                  setSelectedTargetTranche(2);
                  setFundingStep(3);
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
    </div>
  );
}
