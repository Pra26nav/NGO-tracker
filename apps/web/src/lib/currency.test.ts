import { formatInr, ethToInr, ethToInrRaw, inrToEth, formatInrLakhs, ETH_TO_INR_RATE } from "./currency";

describe("Currency formatting and conversion utilities", () => {
  it("formats standard INR amounts with Indian comma grouping", () => {
    expect(formatInr(1000)).toBe("₹1,000");
    expect(formatInr(100000)).toBe("₹1,00,000");
    expect(formatInr(13464000)).toBe("₹1,34,64,000");
  });

  it("formats INR without currency symbol when includeSymbol is false", () => {
    expect(formatInr(50000, false)).toBe("50,000");
    expect(formatInr(13464000, false)).toBe("1,34,64,000");
  });

  it("converts ETH to INR string format correctly", () => {
    expect(ethToInr(1.0)).toBe("₹2,69,280");
    expect(ethToInr(50.0)).toBe("₹1,34,64,000");
  });

  it("computes raw unformatted INR from ETH", () => {
    expect(ethToInrRaw(1.0)).toBe(ETH_TO_INR_RATE);
    expect(ethToInrRaw(0)).toBe(0);
  });

  it("converts INR to ETH with fixed precision", () => {
    expect(inrToEth(269280)).toBe(1.0);
    expect(inrToEth(13464000)).toBe(50.0);
  });

  it("formats amounts in Lakhs and Crores", () => {
    expect(formatInrLakhs(100000)).toBe("₹1.00 L");
    expect(formatInrLakhs(13464000)).toBe("₹1.35 Cr");
  });
});
