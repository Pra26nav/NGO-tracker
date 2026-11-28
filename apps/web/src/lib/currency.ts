/**
 * Currency utility for "The Black Hole Ledger"
 * Ensures Indian Rupees (₹ INR) is the primary headline currency across all views,
 * while maintaining ETH as the underlying cryptographic proof / smart contract unit.
 *
 * Deterministic benchmark: 1 ETH = $3,200 USD = ₹2,69,280 INR (1 USD = ₹84.15 INR)
 */

export const ETH_TO_INR = 269280;
export const USD_TO_INR = 84.15;
export const ETH_TO_USD = 3200;

/**
 * Format a numeric INR amount using Indian number grouping (e.g. ₹1,34,64,000)
 */
export function formatInr(amountInr: number, includeSymbol: boolean = true): string {
  if (isNaN(amountInr)) return includeSymbol ? "₹0" : "0";
  const rounded = Math.round(amountInr);
  const formatted = new Intl.NumberFormat("en-IN").format(rounded);
  return includeSymbol ? `₹${formatted}` : formatted;
}

/**
 * Convert ETH to formatted INR string (e.g. 14.6 ETH -> ₹39,31,488)
 */
export function ethToInr(eth: number, includeSymbol: boolean = true): string {
  if (isNaN(eth)) return includeSymbol ? "₹0" : "0";
  return formatInr(eth * ETH_TO_INR, includeSymbol);
}

/**
 * Convert ETH to raw numeric INR amount
 */
export function ethToInrRaw(eth: number): number {
  if (isNaN(eth)) return 0;
  return Number((eth * ETH_TO_INR).toFixed(2));
}

/**
 * Convert INR input back to 4-decimal ETH for smart contract calls
 */
export function inrToEth(inr: number): number {
  if (isNaN(inr) || inr <= 0) return 0;
  return Number((inr / ETH_TO_INR).toFixed(4));
}

/**
 * Format an INR amount in Indian Lakhs/Crores for compact subtext (e.g. ₹40.39 Lakhs)
 */
export function formatInrLakhs(amountInr: number): string {
  if (isNaN(amountInr)) return "₹0.00L";
  if (amountInr >= 10000000) {
    const crores = amountInr / 10000000;
    return `₹${crores.toFixed(2)} Cr`;
  }
  const lakhs = amountInr / 100000;
  return `₹${lakhs.toFixed(2)} Lakhs`;
}

/**
 * Helper to produce a paired Primary (INR) + Secondary (ETH) label object
 */
export function formatCurrencyPair(ethAmount: number) {
  return {
    primaryInr: ethToInr(ethAmount),
    secondaryEth: `${ethAmount.toFixed(2)} ETH`,
    rawInr: ethToInrRaw(ethAmount),
  };
}

