import {
  PURPOSE_BOUND_ESCROW_ABI,
  DEFAULT_ESCROW_ADDRESS,
  TENDER_VENDOR_ENTITIES,
  ON_CHAIN_TENDERS_SEED,
} from "./escrowAbi";

describe("PurposeBoundEscrow ABI and Configuration", () => {
  it("exports a valid non-empty ABI array", () => {
    expect(Array.isArray(PURPOSE_BOUND_ESCROW_ABI)).toBe(true);
    expect(PURPOSE_BOUND_ESCROW_ABI.length).toBeGreaterThan(10);
  });

  it("contains essential escrow function definitions", () => {
    const functionNames = PURPOSE_BOUND_ESCROW_ABI.filter((item) => item.type === "function").map(
      (item) => "name" in item && item.name
    );

    expect(functionNames).toContain("depositToTender");
    expect(functionNames).toContain("verifyAndReleaseTranche");
    expect(functionNames).toContain("emergencyFreeze");
    expect(functionNames).toContain("unfreeze");
    expect(functionNames).toContain("resolveAndUnfreezeTranche");
  });

  it("exports a valid default Amoy contract address", () => {
    expect(DEFAULT_ESCROW_ADDRESS).toMatch(/^0x[a-fA-F0-9]{40}$/);
  });

  it("defines certified vendor mapping entities for tenders", () => {
    expect(TENDER_VENDOR_ENTITIES[1]).toBeDefined();
    expect(TENDER_VENDOR_ENTITIES[1].name).toContain("Vidarbha");
    expect(TENDER_VENDOR_ENTITIES[2]).toBeDefined();
    expect(TENDER_VENDOR_ENTITIES[2].name).toContain("Maharashtra");
  });

  it("defines standard seed tenders matching budget cap", () => {
    expect(ON_CHAIN_TENDERS_SEED.length).toBeGreaterThanOrEqual(4);
    const totalCap = ON_CHAIN_TENDERS_SEED.reduce((acc, t) => acc + t.allocatedCap, 0);
    expect(totalCap).toBe(50.0);
  });
});
