const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("PurposeBoundEscrow - Tranche & Auto-Freeze Mistake Recovery", function () {
  let escrow;
  let owner, verifier, vendor, donor;

  beforeEach(async function () {
    [owner, verifier, vendor, donor] = await ethers.getSigners();

    const EscrowFactory = await ethers.getContractFactory("PurposeBoundEscrow");
    escrow = await EscrowFactory.deploy();
    await escrow.waitForDeployment();

    // Set authorized verifier
    await escrow.setVerifier(verifier.address);

    // Create Tender #1 with 4.0 ETH allocated cap (~1.0 ETH per tranche)
    await escrow.createTender(
      "Phase 1: Deep Borewell Drilling",
      "0x4f8a91b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e",
      vendor.address,
      ethers.parseEther("4.0")
    );
  });

  it("should auto-freeze tranche when invoiced amount exceeds tranche cap", async function () {
    const excessiveAmount = ethers.parseEther("1.5"); // Exceeds 1.0 ETH cap
    const dummyProof = ethers.keccak256(ethers.toUtf8Bytes("EXCESSIVE_INVOICE_DEMAND"));

    const tx = await escrow.connect(verifier).verifyAndReleaseTranche(
      1,
      1,
      dummyProof,
      excessiveAmount
    );

    // Verify TrancheAutoFrozen event was emitted
    await expect(tx)
      .to.emit(escrow, "TrancheAutoFrozen")
      .withArgs(1, 1, "INVOICE_EXCEEDS_TRANCHE_CAP");

    const tranche = await escrow.getTenderTranche(1, 1);
    expect(tranche.isFrozen).to.equal(true);
    expect(tranche.isReleased).to.equal(false);
  });

  it("should cleanly resolve clerical mistake and unfreeze tranche via resolveAndUnfreezeTranche", async function () {
    // 1. Trigger over-budget auto-freeze
    const excessiveAmount = ethers.parseEther("1.5");
    const originalProof = ethers.keccak256(ethers.toUtf8Bytes("MISTAKEN_PADDED_INVOICE"));
    await escrow.connect(verifier).verifyAndReleaseTranche(1, 1, originalProof, excessiveAmount);

    let tranche = await escrow.getTenderTranche(1, 1);
    expect(tranche.isFrozen).to.equal(true);
    expect(tranche.isReleased).to.equal(false);

    // 2. Submit corrected invoice proof within authorized cap (e.g. 1.0 ETH)
    const correctedAmount = ethers.parseEther("1.0");
    const correctedProof = ethers.keccak256(ethers.toUtf8Bytes("CORRECTED_INVOICE_WITHIN_CAP"));

    const resolveTx = await escrow.connect(verifier).resolveAndUnfreezeTranche(
      1,
      1,
      correctedProof,
      correctedAmount
    );

    // Verify TrancheResolvedAndUnfrozen event was emitted
    await expect(resolveTx)
      .to.emit(escrow, "TrancheResolvedAndUnfrozen");

    tranche = await escrow.getTenderTranche(1, 1);
    expect(tranche.isFrozen).to.equal(false);
    expect(tranche.isReleased).to.equal(true);
    expect(tranche.workProofHash).to.equal(correctedProof);

    const tender = await escrow.tenders(1);
    expect(tender.releasedAmount).to.equal(correctedAmount);
  });
});
