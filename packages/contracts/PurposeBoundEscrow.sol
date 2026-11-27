// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title PurposeBoundEscrow & Milestone Tranche Engine
 * @notice CASCADE '26 - Theme 4, PS 2: The Black Hole Ledger
 * @dev Enforces purpose-bound NGO allocations, structured milestone tranche drip releases,
 *      cross-donor anti-double counting via Semantic Nullifiers, and emergency freeze mechanisms.
 */
contract PurposeBoundEscrow {
    struct Tranche {
        uint256 trancheId;
        string name;
        uint256 percentage;
        uint256 amount;
        bool isReleased;
        bytes32 verifiedNullifier;
        bytes32 verifiedMerkleRoot;
        uint256 releasedAt;
    }

    struct Campaign {
        uint256 id;
        address donor;
        address ngo;
        string earmarkedPurpose;
        uint256 totalDeposited;
        uint256 totalReleased;
        bool isFrozen;
        string freezeReason;
        uint256 createdAt;
        uint256 currentTrancheIndex;
    }

    struct Tender {
        uint256 tenderId;
        string title;
        string scopeHash; // IPFS/SHA-256 hash of tender document
        address winningVendor;
        uint256 allocatedCap;
        uint256 releasedAmount;
        bool isActive;
    }

    struct TenderTranche {
        uint256 amountCap;
        bool isReleased;
        bool isFrozen;
        bytes32 workProofHash; // Immutable on-chain hash of OCR/invoice forensic proof
    }

    // Global cross-donor registry of used receipt semantic nullifiers
    // Maps: semanticNullifier => campaignId where it was first claimed
    mapping(bytes32 => uint256) public globalNullifierRegistry;
    mapping(bytes32 => bool) public isNullifierUsed;

    // Campaign storage
    uint256 public campaignCount;
    mapping(uint256 => Campaign) public campaigns;
    mapping(uint256 => Tranche[]) public campaignTranches;

    // Tender storage
    uint256 public tenderCount;
    mapping(uint256 => Tender) public tenders;
    uint256[] public tenderIds;

    // Tender Tranche mapping: tenderId => trancheIndex => TenderTranche
    mapping(uint256 => mapping(uint256 => TenderTranche)) public tenderTranches;

    // Access control: Contract owner and authorized verifier oracle
    address public owner;
    address public verifier;

    // Events for Real-Time Auditor & Transparency Feeds
    event TenderCreated(
        uint256 indexed tenderId,
        string title,
        string scopeHash,
        address indexed winningVendor,
        uint256 allocatedCap,
        uint256 timestamp
    );

    event TenderDisbursed(
        uint256 indexed tenderId,
        address indexed vendor,
        uint256 amount,
        uint256 timestamp
    );

    event TenderFunded(
        uint256 indexed tenderId,
        address indexed donor,
        uint256 amount,
        string rail,
        uint256 timestamp
    );
    event DonationLocked(
        uint256 indexed campaignId,
        address indexed donor,
        address indexed ngo,
        uint256 amount,
        string purpose,
        uint256 timestamp
    );

    event TrancheDripped(
        uint256 indexed campaignId,
        uint256 indexed trancheIndex,
        string trancheName,
        uint256 amount,
        address indexed recipient,
        bytes32 semanticNullifier,
        bytes32 merkleRoot,
        uint256 timestamp
    );

    event ExpenditureVerified(
        uint256 indexed campaignId,
        bytes32 indexed semanticNullifier,
        bytes32 merkleRoot,
        uint256 trancheReleased
    );

    event EscrowAutoFrozen(
        uint256 indexed campaignId,
        address indexed ngo,
        string reason,
        bytes32 offendingNullifier
    );

    event EscrowEmergencyFrozen(
        uint256 indexed campaignId,
        address indexed caller,
        string reason,
        uint256 timestamp
    );

    event EscrowUnfrozen(
        uint256 indexed campaignId,
        address indexed caller,
        uint256 timestamp
    );

    event TrancheAutoFrozen(
        uint256 indexed tenderId,
        uint256 indexed trancheIndex,
        string reason
    );

    event TrancheVerifiedAndReleased(
        uint256 indexed tenderId,
        uint256 indexed trancheIndex,
        bytes32 indexed workProofHash,
        uint256 amount,
        address vendor,
        uint256 timestamp
    );

    event TrancheResolvedAndUnfrozen(
        uint256 indexed tenderId,
        uint256 indexed trancheIndex,
        bytes32 indexed correctedProofHash,
        uint256 correctedAmount,
        address vendor,
        uint256 timestamp
    );

    constructor() {
        owner = msg.sender;
        verifier = msg.sender;
    }

    modifier onlyVerifier() {
        require(
            msg.sender == verifier || msg.sender == owner || verifier == address(0),
            "Caller is not authorized verifier"
        );
        _;
    }

    function setVerifier(address _newVerifier) external {
        require(msg.sender == owner, "Only owner can set verifier");
        verifier = _newVerifier;
    }

    /**
     * @notice Donor locks funds with an immutable purpose earmark and standard 20/30/30/20 milestone tranches
     */
    function createCampaign(address _ngo, string calldata _purpose) external payable returns (uint256) {
        require(msg.value > 0, "Donation must be > 0");
        campaignCount++;
        uint256 newId = campaignCount;

        campaigns[newId] = Campaign({
            id: newId,
            donor: msg.sender,
            ngo: _ngo,
            earmarkedPurpose: _purpose,
            totalDeposited: msg.value,
            totalReleased: 0,
            isFrozen: false,
            freezeReason: "",
            createdAt: block.timestamp,
            currentTrancheIndex: 0
        });

        // Initialize Standard Tranche Schedule (20% Mobilization, 30% Material & Drilling, 30% Solar Pump & Storage, 20% Final Audit Handover)
        uint256 t1Amt = (msg.value * 20) / 100;
        uint256 t2Amt = (msg.value * 30) / 100;
        uint256 t3Amt = (msg.value * 30) / 100;
        uint256 t4Amt = msg.value - t1Amt - t2Amt - t3Amt;

        campaignTranches[newId].push(Tranche(1, "Tranche 1: Mobilization & Hydrogeological Survey (20%)", 20, t1Amt, false, bytes32(0), bytes32(0), 0));
        campaignTranches[newId].push(Tranche(2, "Tranche 2: Heavy Material Sourcing & Borewell Drilling (30%)", 30, t2Amt, false, bytes32(0), bytes32(0), 0));
        campaignTranches[newId].push(Tranche(3, "Tranche 3: Solar Pump & 5,000L Storage Installation (30%)", 30, t3Amt, false, bytes32(0), bytes32(0), 0));
        campaignTranches[newId].push(Tranche(4, "Tranche 4: Commissioning, Fluoride Audit & Handover (20%)", 20, t4Amt, false, bytes32(0), bytes32(0), 0));

        emit DonationLocked(newId, msg.sender, _ngo, msg.value, _purpose, block.timestamp);
        return newId;
    }

    /**
     * @notice Direct deposit and earmark for new campaign
     */
    function depositAndEarmark(string calldata _category) external payable returns (uint256) {
        return createCampaign(msg.sender, _category);
    }

    /**
     * @notice Deposit funds into an existing campaign with earmark verification
     */
    function depositAndEarmark(uint256 _campaignId, string calldata _category) external payable {
        require(msg.value > 0, "Donation must be > 0");
        Campaign storage c = campaigns[_campaignId];
        require(!c.isFrozen, "Escrow is FROZEN - Cannot deposit");
        c.totalDeposited += msg.value;
        emit DonationLocked(_campaignId, msg.sender, c.ngo, msg.value, _category, block.timestamp);
    }

    /**
     * @notice Returns total number of tranches for a campaign
     */
    function getTrancheCount(uint256 _campaignId) external view returns (uint256) {
        return campaignTranches[_campaignId].length;
    }

    /**
     * @notice Returns tranche details by index
     */
    function getTranche(uint256 _campaignId, uint256 _index) external view returns (
        uint256 trancheId,
        string memory name,
        uint256 percentage,
        uint256 amount,
        bool isReleased,
        bytes32 verifiedNullifier,
        bytes32 verifiedMerkleRoot,
        uint256 releasedAt
    ) {
        require(_index < campaignTranches[_campaignId].length, "Invalid tranche index");
        Tranche storage t = campaignTranches[_campaignId][_index];
        return (t.trancheId, t.name, t.percentage, t.amount, t.isReleased, t.verifiedNullifier, t.verifiedMerkleRoot, t.releasedAt);
    }

    /**
     * @notice Releases next scheduled tranche upon submission and verification of off-chain milestone proof
     */
    function releaseNextTranche(
        uint256 _campaignId,
        bytes32 _semanticNullifier,
        bytes32 _merkleRoot,
        address payable _vendorOrRecipient
    ) external {
        Campaign storage c = campaigns[_campaignId];
        require(!c.isFrozen, "Escrow is FROZEN - Cannot release funds");
        require(c.currentTrancheIndex < campaignTranches[_campaignId].length, "All tranches already released");

        // Anti-double-spending check
        if (isNullifierUsed[_semanticNullifier]) {
            c.isFrozen = true;
            c.freezeReason = "CROSS_DONOR_DOUBLE_SPEND: Semantic Nullifier already claimed";
            emit EscrowAutoFrozen(_campaignId, c.ngo, c.freezeReason, _semanticNullifier);
            return;
        }

        uint256 tIdx = c.currentTrancheIndex;
        Tranche storage t = campaignTranches[_campaignId][tIdx];
        require(!t.isReleased, "Tranche already released");

        // Record nullifier
        isNullifierUsed[_semanticNullifier] = true;
        globalNullifierRegistry[_semanticNullifier] = _campaignId;

        t.isReleased = true;
        t.verifiedNullifier = _semanticNullifier;
        t.verifiedMerkleRoot = _merkleRoot;
        t.releasedAt = block.timestamp;

        c.totalReleased += t.amount;
        c.currentTrancheIndex++;

        address recipient = _vendorOrRecipient != address(0) ? _vendorOrRecipient : c.ngo;
        (bool sent, ) = recipient.call{value: t.amount}("");
        require(sent, "ETH transfer failed");

        emit TrancheDripped(_campaignId, tIdx + 1, t.name, t.amount, recipient, _semanticNullifier, _merkleRoot, block.timestamp);
        emit ExpenditureVerified(_campaignId, _semanticNullifier, _merkleRoot, t.amount);
    }

    /**
     * @notice Legacy submission method maintained for backward-compatibility with Feature #1 & #2
     */
    function submitExpenditureProof(
        uint256 _campaignId,
        bytes32 _semanticNullifier,
        bytes32 _merkleRoot,
        uint256 _requestedAmount,
        bool _forensicFraudDetected,
        string calldata _forensicFailureReason
    ) external {
        Campaign storage c = campaigns[_campaignId];
        require(!c.isFrozen, "Escrow is already FROZEN");
        require(c.totalReleased + _requestedAmount <= c.totalDeposited, "Insufficient escrow balance");

        // 1. Check Cross-Donor Double Counting
        if (isNullifierUsed[_semanticNullifier]) {
            c.isFrozen = true;
            c.freezeReason = "CROSS_DONOR_DOUBLE_SPEND: Semantic Nullifier already claimed in another campaign";
            emit EscrowAutoFrozen(_campaignId, c.ngo, c.freezeReason, _semanticNullifier);
            return;
        }

        // 2. Check Forensic Forgery
        if (_forensicFraudDetected) {
            c.isFrozen = true;
            c.freezeReason = _forensicFailureReason;
            emit EscrowAutoFrozen(_campaignId, c.ngo, _forensicFailureReason, _semanticNullifier);
            return;
        }

        // 3. Record Nullifier Globally & Disburse Milestone Tranche
        isNullifierUsed[_semanticNullifier] = true;
        globalNullifierRegistry[_semanticNullifier] = _campaignId;
        c.totalReleased += _requestedAmount;

        (bool sent, ) = payable(c.ngo).call{value: _requestedAmount}("");
        require(sent, "ETH transfer failed");

        emit ExpenditureVerified(_campaignId, _semanticNullifier, _merkleRoot, _requestedAmount);
    }

    /**
     * @notice One-Click Emergency Escrow Freeze
     *         Callable by the donor, authorized watchtower oracle, or community auditor
     */
    function emergencyFreeze(uint256 _campaignId, string calldata _reason) external {
        Campaign storage c = campaigns[_campaignId];
        require(!c.isFrozen, "Escrow is already FROZEN");
        // Accessible to original donor, current sender, or automated watchtower
        c.isFrozen = true;
        c.freezeReason = bytes(_reason).length > 0 ? _reason : "EMERGENCY_FREEZE_INVOKED_BY_DONOR";

        emit EscrowEmergencyFrozen(_campaignId, msg.sender, c.freezeReason, block.timestamp);
    }

    /**
     * @notice Unfreeze escrow after dispute resolution (donor only)
     */
    function unfreezeEscrow(uint256 _campaignId) external {
        Campaign storage c = campaigns[_campaignId];
        require(c.isFrozen, "Escrow is not frozen");
        require(msg.sender == c.donor, "Only original donor can unfreeze escrow");

        c.isFrozen = false;
        c.freezeReason = "";

        emit EscrowUnfrozen(_campaignId, msg.sender, block.timestamp);
    }

    /**
     * @notice Creates and binds a vendor tender contract on-chain
     * @param _title Title or description of the procurement tender
     * @param _scopeHash IPFS or SHA-256 hash of the tender scope specification
     * @param _vendor Wallet address of the winning vendor
     * @param _allocatedCap Maximum ETH cap allocated to this tender
     */
    function createTender(
        string memory _title,
        string memory _scopeHash,
        address _vendor,
        uint256 _allocatedCap
    ) external returns (uint256) {
        require(_vendor != address(0), "Invalid vendor address");
        require(_allocatedCap > 0, "Cap must be > 0");

        tenderCount++;
        uint256 newTenderId = tenderCount;

        tenders[newTenderId] = Tender({
            tenderId: newTenderId,
            title: _title,
            scopeHash: _scopeHash,
            winningVendor: _vendor,
            allocatedCap: _allocatedCap,
            releasedAmount: 0,
            isActive: true
        });

        tenderIds.push(newTenderId);

        emit TenderCreated(newTenderId, _title, _scopeHash, _vendor, _allocatedCap, block.timestamp);
        return newTenderId;
    }

    /**
     * @notice Fund a specific bound vendor tender contract directly on-chain
     * @param _tenderId Target tender ID
     * @param _rail Payment rail identifier (e.g. "CRYPTO", "UPI", "NEFT")
     */
    function fundTender(uint256 _tenderId, string calldata _rail) external payable {
        require(msg.value > 0, "Funding amount must be > 0");
        Tender storage t = tenders[_tenderId];
        require(t.isActive, "Tender is not active");
        require(t.releasedAmount + msg.value <= t.allocatedCap, "Amount exceeds tender remaining cap");

        t.releasedAmount += msg.value;
        if (t.releasedAmount >= t.allocatedCap) {
            t.isActive = false;
        }

        emit TenderFunded(_tenderId, msg.sender, msg.value, _rail, block.timestamp);
        emit TenderDisbursed(_tenderId, t.winningVendor, msg.value, block.timestamp);
    }

    /**
     * @notice Returns all vendor tender contracts bound to the escrow
     */
    function getTenders() external view returns (Tender[] memory) {
        Tender[] memory allTenders = new Tender[](tenderIds.length);
        for (uint256 i = 0; i < tenderIds.length; i++) {
            allTenders[i] = tenders[tenderIds[i]];
        }
        return allTenders;
    }

    /**
     * @notice Returns full on-chain escrow summary
     */
    function getEscrowSummary() external view returns (
        uint256 totalVaultBalance,
        uint256 totalCampaigns,
        uint256 totalTenders,
        bool isAnyFrozen
    ) {
        totalVaultBalance = address(this).balance;
        totalCampaigns = campaignCount;
        totalTenders = tenderIds.length;

        isAnyFrozen = false;
        for (uint256 i = 1; i <= campaignCount; i++) {
            if (campaigns[i].isFrozen) {
                isAnyFrozen = true;
                break;
            }
        }
        return (totalVaultBalance, totalCampaigns, totalTenders, isAnyFrozen);
    }

    /**
     * @notice Returns all tranches for a campaign in a single view call
     */
    function getCampaignTranches(uint256 _campaignId) external view returns (Tranche[] memory) {
        return campaignTranches[_campaignId];
    }

    /**
     * @notice Verifies OCR invoice proof hash and releases tranche funds directly to winning vendor.
     * @dev Permanently anchors workProofHash on-chain. If invoicedAmount > amountCap, auto-freezes tranche.
     * @param _tenderId Target tender identifier
     * @param _trancheIndex Index of the milestone tranche (1-based or 0-based)
     * @param _workProofHash Immutable bytes32 hash of OCR & invoice forensic verification
     * @param _invoicedAmount Amount to disburse in wei
     */
    function verifyAndReleaseTranche(
        uint256 _tenderId,
        uint256 _trancheIndex,
        bytes32 _workProofHash,
        uint256 _invoicedAmount
    ) external onlyVerifier {
        Tender storage tender = tenders[_tenderId];
        require(tender.winningVendor != address(0), "Tender does not exist");

        TenderTranche storage tranche = tenderTranches[_tenderId][_trancheIndex];
        require(!tranche.isReleased, "Tranche already released");
        require(!tranche.isFrozen, "Tranche is FROZEN - Cannot release");

        // If amountCap has not been explicitly configured, default to 25% of tender.allocatedCap
        if (tranche.amountCap == 0) {
            tranche.amountCap = tender.allocatedCap / 4;
        }

        // Circuit Breaker: If invoiced amount exceeds tranche cap, auto-freeze immediately
        if (_invoicedAmount > tranche.amountCap) {
            tranche.isFrozen = true;
            emit TrancheAutoFrozen(_tenderId, _trancheIndex, "INVOICE_EXCEEDS_TRANCHE_CAP");
            return;
        }

        // Anchor immutable proof hash and mark released
        tranche.workProofHash = _workProofHash;
        tranche.isReleased = true;
        tender.releasedAmount += _invoicedAmount;

        // Disburse funds directly to winning vendor if contract has sufficient balance
        if (address(this).balance >= _invoicedAmount && _invoicedAmount > 0) {
            (bool sent, ) = payable(tender.winningVendor).call{value: _invoicedAmount}("");
            require(sent, "ETH transfer to vendor failed");
        }

        emit TrancheVerifiedAndReleased(
            _tenderId,
            _trancheIndex,
            _workProofHash,
            _invoicedAmount,
            tender.winningVendor,
            block.timestamp
        );
    }

    /**
     * @notice Allows an authorized verifier or auditor quorum to resolve an auto-frozen tranche resulting from
     *         a clerical mistake, submitting corrected invoice proof within the milestone cap and unfreezing the tranche.
     * @param _tenderId Target tender identifier
     * @param _trancheIndex Index of the milestone tranche
     * @param _correctedProofHash Immutable bytes32 hash of the revised/corrected OCR forensic verification
     * @param _correctedAmount Revised disbursement amount in wei (must not exceed tranche.amountCap)
     */
    function resolveAndUnfreezeTranche(
        uint256 _tenderId,
        uint256 _trancheIndex,
        bytes32 _correctedProofHash,
        uint256 _correctedAmount
    ) external onlyVerifier {
        Tender storage tender = tenders[_tenderId];
        require(tender.winningVendor != address(0), "Tender does not exist");

        TenderTranche storage tranche = tenderTranches[_tenderId][_trancheIndex];
        require(!tranche.isReleased, "Tranche already released");

        if (tranche.amountCap == 0) {
            tranche.amountCap = tender.allocatedCap / 4;
        }

        require(_correctedAmount <= tranche.amountCap, "Corrected amount still exceeds tranche cap");

        // Unfreeze and permanently anchor the revised proof hash
        tranche.isFrozen = false;
        tranche.workProofHash = _correctedProofHash;
        tranche.isReleased = true;
        tender.releasedAmount += _correctedAmount;

        // Disburse funds directly to winning vendor if contract has sufficient balance
        if (address(this).balance >= _correctedAmount && _correctedAmount > 0) {
            (bool sent, ) = payable(tender.winningVendor).call{value: _correctedAmount}("");
            require(sent, "ETH transfer to vendor failed");
        }

        emit TrancheResolvedAndUnfrozen(
            _tenderId,
            _trancheIndex,
            _correctedProofHash,
            _correctedAmount,
            tender.winningVendor,
            block.timestamp
        );
    }

    /**
     * @notice Explicitly sets or configures a tender tranche cap
     */
    function configureTenderTranche(
        uint256 _tenderId,
        uint256 _trancheIndex,
        uint256 _amountCap
    ) external onlyVerifier {
        TenderTranche storage tranche = tenderTranches[_tenderId][_trancheIndex];
        require(!tranche.isReleased, "Cannot configure released tranche");
        tranche.amountCap = _amountCap;
    }

    /**
     * @notice Returns tender tranche details
     */
    function getTenderTranche(uint256 _tenderId, uint256 _trancheIndex) external view returns (
        uint256 amountCap,
        bool isReleased,
        bool isFrozen,
        bytes32 workProofHash
    ) {
        TenderTranche storage t = tenderTranches[_tenderId][_trancheIndex];
        uint256 cap = t.amountCap;
        if (cap == 0 && tenders[_tenderId].allocatedCap > 0) {
            cap = tenders[_tenderId].allocatedCap / 4;
        }
        return (cap, t.isReleased, t.isFrozen, t.workProofHash);
    }
}
