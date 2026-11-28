export const ESCROW_CONTRACT_ADDRESS = "0x3Af19B02cD319985E1e012399F319114d5e56E1" as const;

export const ESCROW_NETWORKS = {
  baseSepolia: {
    chainId: 84532,
    name: "Base Sepolia Testnet",
    rpcUrl: "https://sepolia.base.org",
    blockExplorer: "https://sepolia.basescan.org",
    address: ESCROW_CONTRACT_ADDRESS,
  },
  polygonAmoy: {
    chainId: 80002,
    name: "Polygon Amoy Testnet",
    rpcUrl: "https://rpc-amoy.polygon.technology",
    blockExplorer: "https://amoy.polygonscan.com",
    address: ESCROW_CONTRACT_ADDRESS,
  },
  sepolia: {
    chainId: 11155111,
    name: "Ethereum Sepolia",
    rpcUrl: "https://rpc.sepolia.org",
    blockExplorer: "https://sepolia.etherscan.io",
    address: ESCROW_CONTRACT_ADDRESS,
  },
} as const;

export interface OnChainTender {
  tenderId: number;
  title: string;
  scopeHash: string;
  winningVendor: `0x${string}` | string;
  allocatedCap: number;
  allocatedCapWei: bigint;
  releasedAmount: number;
  releasedAmountWei: bigint;
  remainingAmount: number;
  utilizationPct: number;
  isSettled: boolean;
  isActive: boolean;
  txHash?: string;
  createdAt?: string;
}

export const TENDER_VENDOR_ENTITIES: Record<number, { name: string; settlementId: string }> = {
  1: {
    name: "Vidarbha Geo-Surveyors Pvt Ltd",
    settlementId: "HDFC-VPA-SETTLE-VWW01",
  },
  2: {
    name: "Maharashtra Borewell & PVC Supply Co.",
    settlementId: "ICICI-VPA-SETTLE-MH9988",
  },
  3: {
    name: "Apex Solar Pumps & Green Energy Corp",
    settlementId: "SBI-VPA-SETTLE-SOLAR44",
  },
  4: {
    name: "GeoHydro Tech Auditing Labs",
    settlementId: "AXIS-VPA-SETTLE-AUDIT55",
  },
};

export interface OnChainTranche {
  trancheId: number;
  name: string;
  percentage: number;
  amountEth: number;
  amountWei: bigint;
  isReleased: boolean;
  verifiedNullifier: string;
  verifiedMerkleRoot: string;
  releasedAt: number;
}

export interface OnChainTenderTranche {
  amountCap: number;
  amountCapWei: bigint;
  isReleased: boolean;
  isFrozen: boolean;
  workProofHash: `0x${string}` | string;
}

export const PURPOSE_BOUND_ESCROW_ABI = [
  // Functions
  {
    type: "function",
    name: "fundTender",
    stateMutability: "payable",
    inputs: [
      { name: "_tenderId", type: "uint256" },
      { name: "_rail", type: "string" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "createTender",
    stateMutability: "nonpayable",
    inputs: [
      { name: "_title", type: "string" },
      { name: "_scopeHash", type: "string" },
      { name: "_vendor", type: "address" },
      { name: "_allocatedCap", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "getTenders",
    stateMutability: "view",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "tuple[]",
        components: [
          { name: "tenderId", type: "uint256" },
          { name: "title", type: "string" },
          { name: "scopeHash", type: "string" },
          { name: "winningVendor", type: "address" },
          { name: "allocatedCap", type: "uint256" },
          { name: "releasedAmount", type: "uint256" },
          { name: "isActive", type: "bool" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "getEscrowSummary",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "totalVaultBalance", type: "uint256" },
      { name: "totalCampaigns", type: "uint256" },
      { name: "totalTenders", type: "uint256" },
      { name: "isAnyFrozen", type: "bool" },
    ],
  },
  {
    type: "function",
    name: "getCampaignTranches",
    stateMutability: "view",
    inputs: [{ name: "_campaignId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple[]",
        components: [
          { name: "trancheId", type: "uint256" },
          { name: "name", type: "string" },
          { name: "percentage", type: "uint256" },
          { name: "amount", type: "uint256" },
          { name: "isReleased", type: "bool" },
          { name: "verifiedNullifier", type: "bytes32" },
          { name: "verifiedMerkleRoot", type: "bytes32" },
          { name: "releasedAt", type: "uint256" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "createCampaign",
    stateMutability: "payable",
    inputs: [
      { name: "_ngo", type: "address" },
      { name: "_purpose", type: "string" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "depositAndEarmark",
    stateMutability: "payable",
    inputs: [
      { name: "_campaignId", type: "uint256" },
      { name: "_category", type: "string" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "releaseNextTranche",
    stateMutability: "nonpayable",
    inputs: [
      { name: "_campaignId", type: "uint256" },
      { name: "_semanticNullifier", type: "bytes32" },
      { name: "_merkleRoot", type: "bytes32" },
      { name: "_vendorOrRecipient", type: "address" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "emergencyFreeze",
    stateMutability: "nonpayable",
    inputs: [
      { name: "_campaignId", type: "uint256" },
      { name: "_reason", type: "string" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "unfreezeEscrow",
    stateMutability: "nonpayable",
    inputs: [{ name: "_campaignId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "campaigns",
    stateMutability: "view",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [
      { name: "id", type: "uint256" },
      { name: "donor", type: "address" },
      { name: "ngo", type: "address" },
      { name: "earmarkedPurpose", type: "string" },
      { name: "totalDeposited", type: "uint256" },
      { name: "totalReleased", type: "uint256" },
      { name: "isFrozen", type: "bool" },
      { name: "freezeReason", type: "string" },
      { name: "createdAt", type: "uint256" },
      { name: "currentTrancheIndex", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "campaignCount",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "tenderCount",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "tenders",
    stateMutability: "view",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [
      { name: "tenderId", type: "uint256" },
      { name: "title", type: "string" },
      { name: "scopeHash", type: "string" },
      { name: "winningVendor", type: "address" },
      { name: "allocatedCap", type: "uint256" },
      { name: "releasedAmount", type: "uint256" },
      { name: "isActive", type: "bool" },
    ],
  },
  {
    type: "function",
    name: "verifyAndReleaseTranche",
    stateMutability: "nonpayable",
    inputs: [
      { name: "_tenderId", type: "uint256" },
      { name: "_trancheIndex", type: "uint256" },
      { name: "_workProofHash", type: "bytes32" },
      { name: "_invoicedAmount", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "resolveAndUnfreezeTranche",
    stateMutability: "nonpayable",
    inputs: [
      { name: "_tenderId", type: "uint256" },
      { name: "_trancheIndex", type: "uint256" },
      { name: "_correctedProofHash", type: "bytes32" },
      { name: "_correctedAmount", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "configureTenderTranche",
    stateMutability: "nonpayable",
    inputs: [
      { name: "_tenderId", type: "uint256" },
      { name: "_trancheIndex", type: "uint256" },
      { name: "_amountCap", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getTenderTranche",
    stateMutability: "view",
    inputs: [
      { name: "_tenderId", type: "uint256" },
      { name: "_trancheIndex", type: "uint256" },
    ],
    outputs: [
      { name: "amountCap", type: "uint256" },
      { name: "isReleased", type: "bool" },
      { name: "isFrozen", type: "bool" },
      { name: "workProofHash", type: "bytes32" },
    ],
  },
  // Events
  {
    type: "event",
    name: "TenderCreated",
    inputs: [
      { name: "tenderId", type: "uint256", indexed: true },
      { name: "title", type: "string", indexed: false },
      { name: "scopeHash", type: "string", indexed: false },
      { name: "winningVendor", type: "address", indexed: true },
      { name: "allocatedCap", type: "uint256", indexed: false },
      { name: "timestamp", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "TenderDisbursed",
    inputs: [
      { name: "tenderId", type: "uint256", indexed: true },
      { name: "vendor", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "timestamp", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "DonationLocked",
    inputs: [
      { name: "campaignId", type: "uint256", indexed: true },
      { name: "donor", type: "address", indexed: true },
      { name: "ngo", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "purpose", type: "string", indexed: false },
      { name: "timestamp", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "TrancheDripped",
    inputs: [
      { name: "campaignId", type: "uint256", indexed: true },
      { name: "trancheIndex", type: "uint256", indexed: true },
      { name: "trancheName", type: "string", indexed: false },
      { name: "amount", type: "uint256", indexed: false },
      { name: "recipient", type: "address", indexed: true },
      { name: "semanticNullifier", type: "bytes32", indexed: false },
      { name: "merkleRoot", type: "bytes32", indexed: false },
      { name: "timestamp", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "EscrowAutoFrozen",
    inputs: [
      { name: "campaignId", type: "uint256", indexed: true },
      { name: "ngo", type: "address", indexed: true },
      { name: "reason", type: "string", indexed: false },
      { name: "offendingNullifier", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "EscrowEmergencyFrozen",
    inputs: [
      { name: "campaignId", type: "uint256", indexed: true },
      { name: "caller", type: "address", indexed: true },
      { name: "reason", type: "string", indexed: false },
      { name: "timestamp", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "EscrowUnfrozen",
    inputs: [
      { name: "campaignId", type: "uint256", indexed: true },
      { name: "caller", type: "address", indexed: true },
      { name: "timestamp", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "TrancheAutoFrozen",
    inputs: [
      { name: "tenderId", type: "uint256", indexed: true },
      { name: "trancheIndex", type: "uint256", indexed: true },
      { name: "reason", type: "string", indexed: false },
    ],
  },
  {
    type: "event",
    name: "TrancheVerifiedAndReleased",
    inputs: [
      { name: "tenderId", type: "uint256", indexed: true },
      { name: "trancheIndex", type: "uint256", indexed: true },
      { name: "workProofHash", type: "bytes32", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "vendor", type: "address", indexed: false },
      { name: "timestamp", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "TrancheResolvedAndUnfrozen",
    inputs: [
      { name: "tenderId", type: "uint256", indexed: true },
      { name: "trancheIndex", type: "uint256", indexed: true },
      { name: "correctedProofHash", type: "bytes32", indexed: true },
      { name: "correctedAmount", type: "uint256", indexed: false },
      { name: "vendor", type: "address", indexed: false },
      { name: "timestamp", type: "uint256", indexed: false },
    ],
  },
] as const;

